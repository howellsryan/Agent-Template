#!/usr/bin/env node
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {holdsCredential} from './lib/diff.mjs'
import {
  branchName, branchState, defaultBranch, git, MANIFEST_FILE, originSlug, readEvents, readJson, repoRoot, stateDir, writeJson,
} from './lib/repo.mjs'

const USAGE = `Usage:
  record.mjs show
  record.mjs post --pr <number> | --hard-stop "<what failed>"
      --verify-failures <n> --scope-requests <n> --corrections <n>
      [--fixes <pull request number or commit>]
      [--happened "…" --cause "…" --catch "…" | --no-lesson "why there is none"]

  --verify-failures   rounds where the verify subagent found a criterion not met, not gate runs
  --scope-requests    times build asked to go outside its scope
  --corrections       times the user had to correct the work`

const COUNTS = ['verify-failures', 'scope-requests', 'corrections']
const LESSON = ['happened', 'cause', 'catch']
const TEXTS = ['hard-stop', 'fixes', ...LESSON, 'no-lesson']
const FLAGS = ['pr', ...COUNTS, ...TEXTS]
const MAX_TEXT = 300
const MAX_TITLE = 256
const UNMEASURED = 'not measured (hooks did not run)'

class UsageError extends Error {}

const say = text => process.stdout.write(`${text}\n`)
const oneLine = text => String(text).replace(/\s+/g, ' ').trim()
const safe = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/@/g, '@\u200b')

function readFlags(args) {
  const flags = {}
  for (let index = 0; index < args.length; index += 2) {
    const name = args[index].replace(/^--/, '')
    const value = args[index + 1]
    if (!args[index].startsWith('--') || !FLAGS.includes(name)) throw new UsageError(`Unknown argument: ${args[index]}`)
    if (name in flags) throw new UsageError(`--${name} is given twice.`)
    if (value === undefined || FLAGS.some(flag => value === `--${flag}`)) throw new UsageError(`--${name} needs a value.`)
    flags[name] = value
  }
  return flags
}

function parsePost(args) {
  const flags = readFlags(args)
  for (const name of TEXTS.filter(text => text in flags)) {
    flags[name] = oneLine(flags[name])
    if (!flags[name]) throw new UsageError(`--${name} must not be empty.`)
    if (flags[name].length > MAX_TEXT) throw new UsageError(`--${name} is longer than ${MAX_TEXT} characters.`)
  }
  if (('pr' in flags) === ('hard-stop' in flags)) throw new UsageError('Give exactly one of --pr or --hard-stop.')
  if ('pr' in flags && !/^[1-9]\d*$/.test(flags.pr)) throw new UsageError('--pr must be a pull request number.')
  const invalid = COUNTS.filter(name => !/^\d+$/.test(flags[name] ?? ''))
  if (invalid.length > 0) {
    throw new UsageError(`Missing or invalid: ${invalid.map(name => `--${name}`).join(', ')}. Each takes a number, 0 if it never happened.`)
  }
  const missing = LESSON.filter(name => !(name in flags))
  if (missing.length > 0 && missing.length < LESSON.length) {
    throw new UsageError(`A lesson needs all three flags. Missing: ${missing.map(name => `--${name}`).join(', ')}`)
  }
  if (missing.length === 0 && 'no-lesson' in flags) throw new UsageError('Give a lesson or --no-lesson, not both.')
  if ('hard-stop' in flags && 'no-lesson' in flags) throw new UsageError('A hard stop needs a lesson, so --no-lesson is not accepted.')
  return flags
}

function tally(names) {
  const counts = new Map()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return Object.fromEntries(counts)
}

function measure(root, since) {
  const branch = branchName(root)
  const elsewhere = [defaultBranch(root), 'detached']
  const events = readEvents(root)
  const sessions = new Set(events.filter(event => event.branch === branch && event.session).map(event => event.session))
  const fresh = events.filter(event => !since || event.at > since)
  const here = fresh.filter(event => event.branch === branch)
  const hooked = fresh.filter(event => sessions.has(event.session) && [branch, ...elsewhere].includes(event.branch))
  const gates = here.filter(event => event.type === 'gate')
  const reasons = type => here.filter(event => event.type === type).map(event => oneLine(event.reason))
  return {
    kit: readJson(path.join(root, MANIFEST_FILE), {}).version ?? 'unknown',
    at: new Date().toISOString(),
    branch,
    gate: {
      runs: gates.length,
      failed: gates.filter(event => !event.ok).length,
      checks: tally(gates.flatMap(event => event.failed ?? [])),
    },
    waivers: reasons('waive'),
    resets: reasons('reset'),
    approaches: reasons('approach'),
    subagents: sessions.size > 0 ? tally(hooked.filter(event => event.type === 'spawn').flatMap(event => event.roles)) : null,
    repeats: sessions.size > 0 ? hooked.filter(event => event.type === 'repeat').length : null,
  }
}

function triggersOf(record) {
  return [
    [record.gate.failed > 0, 'a full gate run failed'],
    [record.waivers.length > 0, 'a check was waived'],
    [record.resets.length > 0, 'the attempt counters were reset'],
    [record.verifyFailures > 0, 'verification failed'],
    [record.corrections > 0, 'the user corrected the work'],
    [record.fixes, 'this fixes earlier work'],
    [record.hardStop, 'this is a hard stop'],
  ].filter(([fired]) => fired).map(([, name]) => name)
}

function measuredLines(record, text) {
  const {gate, subagents, repeats} = record
  const checks = Object.entries(gate.checks).map(([name, count]) => `${text(name)} ×${count}`).join(', ')
  const roles = Object.entries(subagents ?? {}).map(([name, count]) => `${text(name)} ${count}`).join(', ')
  const listed = (label, reasons) => reasons.length > 0 && `${label}: ${reasons.map(text).join('; ')}`
  return [
    `Full gate: ${gate.runs} run(s), ${gate.failed} failed${checks ? ` (${checks})` : ''}`,
    listed('Waived', record.waivers),
    listed('Counters reset', record.resets),
    listed('New approaches', record.approaches),
    subagents === null ? `Subagents: ${UNMEASURED}` : roles && `Subagents: ${roles}`,
    repeats === null ? `Repeated failures: ${UNMEASURED}` : repeats > 0 && `Repeated failures: ${repeats}`,
  ].filter(Boolean)
}

function renderBody(record) {
  const data = JSON.stringify(record).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/@/g, '\\u0040')
  const lines = [
    ...measuredLines(record, safe),
    `Reported: ${record.verifyFailures} verify failure(s), ${record.scopeRequests} scope request(s), ${record.corrections} correction(s)`,
    record.fixes && `Fixes: ${safe(record.fixes)}`,
    record.lesson && `Happened: ${safe(record.lesson.happened)}`,
    record.lesson && `Cause: ${safe(record.lesson.cause)}`,
    record.lesson && `Catch: ${safe(record.lesson.catch)}`,
    record.noLesson && `No lesson: ${safe(record.noLesson)}`,
  ].filter(Boolean)
  return `<!-- agent-record ${data} -->\n### Session record (agent kit ${safe(record.kit)})\n\n${lines.map(line => `- ${line}`).join('\n')}\n`
}

function askForLesson(triggers) {
  say(`Not posted. A lesson is needed because ${triggers.join(', ')}. Add:
  --happened "what happened"
  --cause "the root cause"
  --catch "what check would have caught it earlier"
or --no-lesson "why there is none" (not for a hard stop).`)
  return 1
}

function send(root, method, endpoint, payload) {
  const result = spawnSync('gh', ['api', endpoint, '--method', method, '--input', '-'], {
    cwd: root,
    encoding: 'utf8',
    input: JSON.stringify(payload),
  })
  if (result.error) return {error: result.error.code === 'ENOENT' ? 'gh is not installed' : result.error.message}
  if (result.status !== 0) return {error: result.stderr.trim().split('\n')[0] || `gh exited with ${result.status}`}
  try {
    return {response: JSON.parse(result.stdout)}
  } catch {
    return {error: 'gh did not answer with JSON'}
  }
}

function publish(root, {pr, title, body, id}) {
  const slug = originSlug(root)
  if (!slug) return {error: 'there is no origin remote to post to'}
  const repo = `repos/${slug}`
  if (id) {
    const endpoint = pr ? `${repo}/issues/comments/${id}` : `${repo}/issues/${id}`
    const patched = send(root, 'PATCH', endpoint, {body})
    if (!patched.error) return {...patched, id}
  }
  const posted = pr
    ? send(root, 'POST', `${repo}/issues/${pr}/comments`, {body})
    : send(root, 'POST', `${repo}/issues`, {title, body, labels: ['agent-record']})
  return posted.error ? posted : {...posted, id: pr ? posted.response.id : posted.response.number}
}

function fallBack(root, {pr, title, body}, why) {
  const file = path.join(stateDir(root), 'record.md')
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, body)
  const where = pr ? `as a comment on pull request ${pr}` : `as an issue titled "${title}" labelled agent-record`
  say(`Could not post: ${why}. The record is saved at ${file}. Post it ${where} with whatever GitHub tool you have, or else include it in your final message.`)
  return 1
}

function post(root, args) {
  const flags = parsePost(args)
  const pr = flags.pr ?? null
  const hardStop = flags['hard-stop'] ?? null
  if (pr && branchName(root) === defaultBranch(root)) {
    throw new UsageError(`This is ${branchName(root)}. Switch to the pull request's branch, because the record covers the current branch.`)
  }
  const target = pr ? `pr:${pr}` : `hard-stop:${hardStop}`
  const stateFile = path.join(stateDir(root), 'records', path.basename(branchState(root)))
  const state = readJson(stateFile, {at: null, targets: {}})
  const previous = state.targets[target]
  const since = previous ? previous.since : state.at

  const record = {
    ...measure(root, since),
    verifyFailures: Number(flags['verify-failures']),
    scopeRequests: Number(flags['scope-requests']),
    corrections: Number(flags.corrections),
    fixes: flags.fixes ?? null,
    hardStop,
  }
  record.triggers = triggersOf(record)
  record.lesson = flags.happened ? {happened: flags.happened, cause: flags.cause, catch: flags.catch} : null
  record.noLesson = flags['no-lesson'] ?? null
  if (record.triggers.length > 0 && !record.lesson && !record.noLesson) return askForLesson(record.triggers)

  const body = renderBody(record)
  if (holdsCredential(body) || holdsCredential(JSON.stringify(record))) {
    say('Not posted: the record holds what looks like a credential. Remove it from the text or the reason that holds it, and rotate it if it was ever pushed.')
    return 1
  }
  const title = hardStop && `Hard stop: ${hardStop.replace(/@/g, '@\u200b')}`.slice(0, MAX_TITLE)
  const message = {pr, title, body, id: previous?.id}
  const published = publish(root, message)
  if (published.error) return fallBack(root, message, published.error)

  writeJson(stateFile, {at: record.at, targets: {...state.targets, [target]: {id: published.id, since}}})
  say(`Posted: ${published.response.html_url}`)
  return 0
}

function show(root) {
  say(measuredLines(measure(root, null), String).join('\n'))
  return 0
}

function main() {
  const [command, ...args] = process.argv.slice(2)
  const root = repoRoot(process.cwd())
  if (!root || git(root, ['rev-parse', '--git-dir']) === null) {
    say('record.mjs needs a git repository.')
    return 2
  }
  try {
    if (command === 'show' && args.length === 0) return show(root)
    if (command === 'post') return post(root, args)
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    say(`${error.message}\n\n${USAGE}`)
    return 2
  }
  say(USAGE)
  return 2
}

process.exitCode = main()
