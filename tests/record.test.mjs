import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {afterEach, beforeEach, test} from 'node:test'
import {gitIn, Repo, run} from './helpers.mjs'

const FAKE_GH = `#!/usr/bin/env node
const fs = require('node:fs')
const argv = process.argv.slice(2)
const input = fs.readFileSync(0, 'utf8')
fs.appendFileSync(process.env.GH_LOG, JSON.stringify({argv, input: JSON.parse(input)}) + '\\n')
const method = argv[argv.indexOf('--method') + 1]
if (['all', method].includes(process.env.GH_FAIL)) {
  process.stderr.write('gh: HTTP 403\\n')
  process.exit(1)
}
process.stdout.write(JSON.stringify({id: 101, number: 7, html_url: 'https://example.test/posted'}))
`

const FAKE_KEY = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('')
const LESSON = ['--happened', 'it broke', '--cause', 'no test', '--catch', 'a unit test']

let repo
beforeEach(() => {
  repo = new Repo().install({checks: {fast: ['true'], full: [{name: 'unit', run: 'test ! -f broken'}]}})
  const bin = path.join(repo.home, 'bin')
  fs.mkdirSync(bin)
  fs.writeFileSync(path.join(bin, 'gh'), FAKE_GH, {mode: 0o755})
  repo.env = {PATH: `${bin}${path.delimiter}${process.env.PATH}`, GH_LOG: path.join(repo.home, 'gh.log')}
})
afterEach(() => repo.dispose())

const record = (...args) => repo.installed('record.mjs', args)
const counts = ({verify = 0, scope = 0, corrections = 0} = {}) => [
  '--verify-failures', `${verify}`, '--scope-requests', `${scope}`, '--corrections', `${corrections}`,
]
const post = (...args) => record('post', '--pr', '3', ...counts(), ...args)

function calls() {
  if (!fs.existsSync(repo.env.GH_LOG)) return []
  return fs.readFileSync(repo.env.GH_LOG, 'utf8').trim().split('\n').map(line => JSON.parse(line))
}

const body = () => calls().at(-1).input.body
const data = (text = body()) => JSON.parse(/^<!-- agent-record (.*) -->$/.exec(text.split('\n')[0])[1])
const visible = (text = body()) => text.slice(text.indexOf('\n') + 1)

function gate(name) {
  repo.write('attempt.txt', name)
  return repo.gate('full')
}

test('keeps a failed full gate after a pass and ignores reused results', () => {
  repo.write('broken', '')
  assert.equal(gate('1').status, 1)
  repo.gate('full')
  repo.remove('broken')
  assert.equal(gate('2').status, 0)
  repo.gate('full')
  repo.gate('fast', '--force')
  assert.equal(post(...LESSON).status, 0)
  assert.deepEqual(data().gate, {runs: 2, failed: 1, checks: {unit: 1}})
  assert.deepEqual(data().triggers, ['a full gate run failed'])
  assert.match(visible(), /Full gate: 2 run\(s\), 1 failed \(unit ×1\)/)
  assert.equal(data().kit, JSON.parse(repo.read('.agents/kit/manifest.json')).version)
  assert.equal(data().branch, 'topic')
})

test('reports waivers, resets and new approaches with their reasons', () => {
  repo.write('broken', '')
  for (const name of ['1', '2', '3']) gate(name)
  repo.write('attempt.txt', '4')
  repo.gate('full', '--new-approach', 'try the parser')
  assert.equal(repo.gate('waive', '--reason', 'needs a phone').status, 0)
  assert.equal(repo.gate('reset', '--reason', 'user chose B').status, 0)
  assert.equal(post(...LESSON).status, 0)
  assert.deepEqual(data().waivers, ['needs a phone'])
  assert.deepEqual(data().resets, ['user chose B'])
  assert.deepEqual(data().approaches, ['try the parser'])
  for (const reason of ['needs a phone', 'user chose B', 'try the parser']) assert.ok(visible().includes(reason), reason)
})

test('says when hooks did not run instead of counting none', () => {
  assert.equal(post().status, 0)
  assert.equal(data().subagents, null)
  assert.equal(data().repeats, null)
  assert.match(visible(), /Subagents: not measured \(hooks did not run\)/)
  assert.match(visible(), /Repeated failures: not measured \(hooks did not run\)/)
})

test('counts subagents and repeated failures that hooks saw for this branch', () => {
  const spawn = (session_id, type) => repo.hook('PreToolUse', {session_id, tool_name: 'Agent', tool_input: {subagent_type: type}})
  gitIn(repo.dir, 'checkout', '--quiet', 'main')
  spawn('early', 'scout')
  spawn('elsewhere', 'verify')
  gitIn(repo.dir, 'checkout', '--quiet', 'topic')
  repo.bash('ls', {session_id: 'early'})
  spawn('s1', 'build')
  spawn('s1', 'build')
  for (let i = 0; i < 4; i += 1) {
    repo.hook('PostToolUseFailure', {session_id: 's1', tool_name: 'Bash', tool_input: {command: 'make'}, error: 'same'})
  }
  assert.equal(post().status, 0)
  assert.deepEqual(data().subagents, {scout: 1, build: 2})
  assert.equal(data().repeats, 1)
  assert.match(visible(), /Subagents: scout 1, build 2/)
  assert.match(visible(), /Repeated failures: 1/)
})

test('skips lines with nothing to say and tolerates a damaged event line', () => {
  repo.bash('ls')
  fs.appendFileSync(path.join(repo.dir, '.git', 'agent-kit', 'events.jsonl'), '{broken\nnull\n')
  assert.equal(post().status, 0)
  assert.deepEqual(data().subagents, {})
  assert.equal(data().repeats, 0)
  assert.doesNotMatch(visible(), /Subagents|Repeated|Waived|reset|approach|Fixes|lesson|Happened/i)
  assert.match(visible(), /Full gate: 0 run\(s\), 0 failed\n/)
  assert.match(visible(), /0 verify failure\(s\), 0 scope request\(s\), 0 correction\(s\)/)
})

test('refuses missing or invalid input and posts nothing', () => {
  const cases = [
    [['post', '--pr', '3', '--verify-failures', '0', '--scope-requests', '0'], /--corrections/],
    [['post', '--pr', '3', ...counts({verify: -1})], /--verify-failures/],
    [['post', ...counts()], /--pr.*--hard-stop/],
    [['post', '--pr', '0', ...counts()], /--pr/],
    [['post', '--pr', '3', '--hard-stop', 'x', ...counts()], /--pr.*--hard-stop/],
    [['post', '--hard-stop', ' ', ...counts()], /--hard-stop/],
    [['post', '--pr', '3', ...counts(), '--happened', 'a', '--cause', 'b'], /--catch/],
    [['post', '--pr', '3', ...counts(), ...LESSON, '--no-lesson', 'x'], /--no-lesson/],
    [['post', '--hard-stop', 'x', ...counts(), '--no-lesson', 'x'], /--no-lesson/],
    [['post', '--pr', '3', ...counts(), '--no-lesson', 'x'.repeat(301)], /--no-lesson.*300/],
    [['post', '--pr', '3', ...counts(), '--wat', '1'], /--wat/],
    [['nonsense'], /Usage/],
  ]
  for (const [args, message] of cases) {
    const result = record(...args)
    assert.equal(result.status, 2, `${args.join(' ')}: ${result.output}`)
    assert.match(result.output, message)
  }
  assert.deepEqual(calls(), [])
})

test('asks for a lesson only when something went wrong', () => {
  for (const args of [counts({verify: 1}), counts({corrections: 2}), [...counts(), '--fixes', '12']]) {
    const result = record('post', '--pr', '3', ...args)
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, /--happened[\s\S]*--cause[\s\S]*--catch[\s\S]*--no-lesson/)
  }
  assert.match(record('post', '--pr', '3', ...counts({verify: 1})).output, /verification failed/)
  assert.equal(record('post', '--hard-stop', 'stuck', ...counts()).status, 1)
  assert.deepEqual(calls(), [])

  assert.equal(record('post', '--pr', '3', ...counts({scope: 2})).status, 0)
  assert.equal(data().lesson, null)
  assert.equal(data().noLesson, null)
  const excused = record('post', '--pr', '3', ...counts({verify: 1}), '--fixes', 'abc1234', '--no-lesson', 'a flaky\n  network')
  assert.equal(excused.status, 0, excused.output)
  assert.equal(data().noLesson, 'a flaky network')
  assert.equal(data().fixes, 'abc1234')
  assert.equal(data().verifyFailures, 1)
  assert.match(visible(), /No lesson: a flaky network/)
})

test('updates its own comment, replaces it if that fails and starts afresh for another pull request', () => {
  gate('1')
  const first = post()
  assert.match(first.output, /https:\/\/example\.test\/posted/)
  gate('2')
  assert.equal(post().status, 0)
  assert.equal(data().gate.runs, 2)
  repo.env.GH_FAIL = 'PATCH'
  assert.equal(post().status, 0)
  delete repo.env.GH_FAIL
  assert.deepEqual(calls().map(call => call.argv.join(' ')), [
    'api repos/acme/app/issues/3/comments --method POST --input -',
    'api repos/acme/app/issues/comments/101 --method PATCH --input -',
    'api repos/acme/app/issues/comments/101 --method PATCH --input -',
    'api repos/acme/app/issues/3/comments --method POST --input -',
  ])
  gate('3')
  assert.equal(record('post', '--pr', '4', ...counts()).status, 0)
  assert.equal(calls().at(-1).argv[1], 'repos/acme/app/issues/4/comments')
  assert.equal(data().gate.runs, 1)
})

test('opens a labelled issue for a hard stop and updates it', () => {
  const args = ['post', '--hard-stop', 'AC-2 cannot pass', ...counts(), ...LESSON]
  assert.equal(record(...args).status, 0)
  assert.equal(calls()[0].argv[1], 'repos/acme/app/issues')
  assert.equal(calls()[0].input.title, 'Hard stop: AC-2 cannot pass')
  assert.deepEqual(calls()[0].input.labels, ['agent-record'])
  assert.equal(data().hardStop, 'AC-2 cannot pass')
  assert.deepEqual(data().lesson, {happened: 'it broke', cause: 'no test', catch: 'a unit test'})
  assert.match(visible(), /Happened: it broke\n.*Cause: no test\n.*Catch: a unit test/)
  assert.equal(record(...args).status, 0)
  assert.equal(calls()[1].argv.join(' '), 'api repos/acme/app/issues/7 --method PATCH --input -')
  assert.deepEqual(Object.keys(calls()[1].input), ['body'])
})

test('saves the record when gh fails or is missing', () => {
  const saved = path.join(repo.dir, '.git', 'agent-kit', 'record.md')
  const check = () => {
    const result = post()
    assert.equal(result.status, 1, result.output)
    assert.ok(result.output.includes(fs.realpathSync(saved)), result.output)
    assert.match(result.output, /comment on pull request 3/)
    assert.equal(data(fs.readFileSync(saved, 'utf8')).branch, 'topic')
    fs.rmSync(saved)
    return result.output
  }
  repo.env.GH_FAIL = 'all'
  assert.match(check(), /HTTP 403/)
  const only = path.join(repo.home, 'only')
  fs.mkdirSync(only)
  for (const name of ['node', 'git']) {
    fs.symlinkSync(run('bash', ['-c', `command -v ${name}`], repo.home).stdout.trim(), path.join(only, name))
  }
  repo.env = {...repo.env, PATH: only}
  assert.match(check(), /gh is not installed/)
})

test('text cannot close the hidden comment, mention people or add markup', () => {
  const hostile = 'done --> @octocat <img src=x> & <!-- more'
  repo.gate('waive', '--reason', hostile)
  assert.equal(post('--happened', hostile, '--cause', hostile, '--catch', hostile).status, 0)
  assert.equal(body().split('-->').length, 2)
  assert.ok(!body().includes('@octocat'))
  assert.doesNotMatch(visible(), /<|>/)
  assert.match(visible(), /@\u200boctocat &lt;img/)
  assert.equal(data().lesson.happened, hostile)
  assert.deepEqual(data().waivers, [hostile])
})

test('refuses to publish a credential without repeating it', () => {
  for (const args of [
    ['post', '--pr', '3', ...counts(), '--no-lesson', `key <${FAKE_KEY}`],
    ['post', '--hard-stop', `<${FAKE_KEY}`, ...counts(), ...LESSON],
  ]) {
    const result = record(...args)
    assert.equal(result.status, 1, result.output)
    assert.match(result.output, /credential/)
    assert.ok(!result.output.includes(FAKE_KEY))
  }
  assert.deepEqual(calls(), [])
  assert.ok(!repo.exists('.git/agent-kit/record.md'))
})

test('shows the measured summary without posting', () => {
  repo.write('broken', '')
  gate('1')
  const result = record('show')
  assert.equal(result.status, 0, result.output)
  assert.match(result.output, /Full gate: 1 run\(s\), 1 failed \(unit ×1\)/)
  assert.deepEqual(calls(), [])
})

test('gives a different hard stop its own issue', () => {
  const stop = text => record('post', '--hard-stop', text, ...counts(), ...LESSON)
  stop('AC-2 cannot pass')
  stop('the deploy hangs')
  assert.deepEqual(calls().map(call => call.argv[3]), ['POST', 'POST'])
})

test('returns to its own comment after recording something else', () => {
  assert.equal(gate('1').status, 0)
  post()
  record('post', '--hard-stop', 'stuck', ...counts(), ...LESSON)
  post()
  assert.equal(calls().at(-1).argv[1], 'repos/acme/app/issues/comments/101')
  assert.equal(data().gate.runs, 1)
})

test('refuses a pull request record from the default branch, where nothing of it was measured', () => {
  gitIn(repo.dir, 'checkout', '--quiet', 'main')
  const result = post()
  assert.equal(result.status, 2)
  assert.match(result.output, /pull request's branch/)
  assert.deepEqual(calls(), [])
})

test('never stores a reason that holds a credential', () => {
  for (const args of [['waive', '--reason'], ['reset', '--reason'], ['full', '--new-approach']]) {
    const result = repo.gate(...args, `token ${FAKE_KEY}`)
    assert.equal(result.status, 2)
    assert.ok(!result.output.includes(FAKE_KEY))
  }
  assert.deepEqual(repo.events(), [])
  assert.equal(post().status, 0)
})

test('says what each count means', () => {
  assert.match(record('post', '--pr', '3').output, /verify-failures.*not gate runs/)
})
