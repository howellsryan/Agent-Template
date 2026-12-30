#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {judgeCommand, pullRequestTarget, sameRepository} from './lib/guard.mjs'
import {
  branchName, defaultBranch, git, loadConfig, logEvent, readJson, receipt, repoRoot, sha256, stateDir, treeHash, writeJson,
} from './lib/repo.mjs'
import {simpleCommands} from './lib/shell.mjs'

const GATE = 'node .agents/kit/gate.mjs'
const SESSION_DAYS = 14
const RECORD_REMINDER = 'Pull request opened. Record how this session went: `node .agents/kit/record.mjs post --pr <number> --verify-failures <n> --scope-requests <n> --corrections <n>`. Verify failures are failed `verify` subagent rounds, not gate runs. It asks for a lesson only when something went wrong.'

function reply(event, fields) {
  return {hookSpecificOutput: {hookEventName: event, ...fields}}
}

function permission(verdict, isAntigravity) {
  if (isAntigravity) return {decision: verdict.decision, reason: verdict.reason}
  return reply('PreToolUse', {permissionDecision: verdict.decision, permissionDecisionReason: verdict.reason})
}

class Session {
  constructor(root, id) {
    this.root = root
    this.id = String(id)
    this.file = path.join(stateDir(root), 'sessions', `${String(id).replace(/[^\w-]/g, '')}.json`)
    this.data = readJson(this.file, {})
  }

  save(fields) {
    this.data = {...this.data, ...fields}
    writeJson(this.file, this.data)
  }
}

function removeOldSessions(root) {
  const directory = path.join(stateDir(root), 'sessions')
  if (!fs.existsSync(directory)) return
  const oldest = Date.now() - SESSION_DAYS * 86_400_000
  for (const name of fs.readdirSync(directory)) {
    const file = path.join(directory, name)
    if (fs.statSync(file).mtimeMs < oldest) fs.rmSync(file, {force: true})
  }
}

function toolInfo(input, isAntigravity) {
  if (isAntigravity) {
    const args = input.toolCall?.args ?? {}
    return {
      name: input.toolCall?.name ?? '',
      args,
      command: args.CommandLine ?? '',
      cwd: args.Cwd ?? input.cwd,
    }
  }
  const args = input.tool_input ?? {}
  return {
    name: input.tool_name ?? '',
    args,
    command: args.command ?? '',
    cwd: input.cwd,
  }
}

function roleName(value) {
  return String(value).replace(/[^\w:-]/g, '').slice(0, 40) || 'unknown'
}

function spawnedRoles(args, isAntigravity) {
  if (!isAntigravity) return [roleName(args.subagent_type ?? 'general-purpose')]
  const batch = Array.isArray(args.Subagents) && args.Subagents.length > 0 ? args.Subagents : [{}]
  return batch.map(item => roleName(item?.TypeName ?? 'unknown'))
}

function noteWork({input, root, session}) {
  if (input.agent_id) return
  try {
    const branch = branchName(root)
    const worked = session.data.worked ?? []
    if (worked.includes(branch)) return
    session.save({worked: [...worked, branch]})
    logEvent(root, {type: 'work', session: session.id})
  } catch (error) {
    process.stderr.write(`agent kit could not note this session: ${error.message}\n`)
  }
}

function onSessionStart({input, root, session, isAntigravity}) {
  removeOldSessions(root)
  if (!session.data.startTree) session.save({startTree: treeHash(root)})
  if (isAntigravity || !['compact', 'resume'].includes(input.source)) return null
  const notes = path.join(stateDir(root), 'notes.md')
  if (!fs.existsSync(notes)) return null
  return reply('SessionStart', {
    additionalContext: `Your saved working notes. Check anything that may have changed since:\n${fs.readFileSync(notes, 'utf8').slice(0, 8000)}`,
  })
}

function onUserPromptSubmit({session}) {
  if (session.data.spawns || session.data.failures) session.save({spawns: 0, failures: {}})
  return null
}

function callKey(input, isAntigravity) {
  const {name, command} = toolInfo(input, isAntigravity)
  return sha256(JSON.stringify([input.agent_id ?? '', name, command])).slice(0, 16)
}

function guardPullRequest(root) {
  const head = receipt(root, git(root, ['rev-parse', 'HEAD^{tree}']))
  if (head?.ok && ['full', 'waived'].includes(head.level)) return null
  return {
    decision: 'deny',
    reason: `The committed version has no passing full gate. Run \`${GATE} full\` on a committed tree, fix what it reports, then open the pull request. If a check cannot run here, record why with \`${GATE} waive --reason "…"\` and say so in the pull request.`,
  }
}

function guardSpawn({input, root, session, config, isAntigravity}) {
  const {args} = toolInfo(input, isAntigravity)
  if (input.agent_id || args.subagent_type === 'web-fetch') return null
  const count = isAntigravity && Array.isArray(args.Subagents) ? Math.max(1, args.Subagents.length) : 1
  const previous = session.data.spawns ?? 0
  const spawns = previous + count
  session.save({spawns})
  logEvent(root, {type: 'spawn', session: session.id, roles: spawnedRoles(args, isAntigravity)})
  if (Math.floor(spawns / config.limits.spawns) === Math.floor(previous / config.limits.spawns)) return null
  return {decision: 'ask', reason: `This is subagent ${spawns} for one request. Each starts from nothing and costs its own context.`}
}

function guardRepeat({input, session, config, isAntigravity}) {
  const count = session.data.failures?.[callKey(input, isAntigravity)]?.count ?? 0
  if (count < config.limits.sameFailure * 2) return null
  return {
    decision: 'ask',
    reason: `This exact command has failed ${count} times in a row with the same error. If the user has not approved another try, stop and report what fails, what you tried and the options.`,
  }
}

function guardCommand(context) {
  const {input, root, config, isAntigravity} = context
  const {command, cwd} = toolInfo(input, isAntigravity)
  const commands = simpleCommands(command)
  const verdicts = commands.map(item => judgeCommand(item, cwd ?? root, config.guard))
  verdicts.push(guardRepeat(context))
  const target = commands.map(pullRequestTarget).find(Boolean)
  if (target && sameRepository(target, root)) verdicts.push(guardPullRequest(root))
  const found = verdicts.filter(Boolean)
  return found.find(verdict => verdict.decision === 'deny') ?? found[0] ?? null
}

function onPreToolUse(context) {
  const {name} = toolInfo(context.input, context.isAntigravity)
  let verdict = null
  if (name === 'Bash' || name === 'run_command') {
    verdict = guardCommand(context)
    noteWork(context)
  } else if (name === 'Agent' || name === 'Task' || name === 'invoke_subagent') verdict = guardSpawn(context)
  else if (/create_pull_request$/.test(name)) verdict = guardPullRequest(context.root)
  else if (/merge_pull_request$/.test(name)) verdict = {decision: 'ask', reason: 'This merges a pull request.'}
  return verdict && permission(verdict, context.isAntigravity)
}

function errorKey(input) {
  const text = String(input.error ?? '').slice(0, 20_000)
  return sha256(text.replace(/0x[0-9a-f]+/gi, '#').replace(/\d+(\.\d+)?/g, '#')).slice(0, 16)
}

function recordFailure({input, root, session, config, isAntigravity}) {
  if (input.is_interrupt) return null
  const key = callKey(input, isAntigravity)
  const error = errorKey(input)
  const previous = session.data.failures?.[key]
  const count = previous?.error === error ? previous.count + 1 : 1
  const recent = Object.entries(session.data.failures ?? {}).filter(([name]) => name !== key).slice(-40)
  session.save({failures: Object.fromEntries([...recent, [key, {error, count}]])})
  if (!input.agent_id && count === config.limits.sameFailure) logEvent(root, {type: 'repeat', session: session.id})
  return count >= config.limits.sameFailure ? count : null
}

function openedPullRequest({input, root, isAntigravity}) {
  if (input.agent_id) return false
  const {name, args, command} = toolInfo(input, isAntigravity)
  if (/create_pull_request$/.test(name)) return !args.owner || !args.repo || sameRepository(`${args.owner}/${args.repo}`, root)
  const target = name === 'Bash' && simpleCommands(command).map(pullRequestTarget).find(Boolean)
  return Boolean(target) && sameRepository(target, root)
}

function onPostToolUse(context) {
  const {input, session, isAntigravity} = context
  if (isAntigravity && input.error) {
    recordFailure(context)
    return null
  }
  const key = callKey(input, isAntigravity)
  if (session.data.failures?.[key]) {
    session.save({failures: Object.fromEntries(Object.entries(session.data.failures).filter(([name]) => name !== key))})
  }
  if (isAntigravity || !openedPullRequest(context)) return null
  return reply('PostToolUse', {additionalContext: RECORD_REMINDER})
}

function onPostToolUseFailure(context) {
  const count = recordFailure(context)
  if (!count) return null
  const limit = context.config.limits.sameFailure
  return reply('PostToolUseFailure', {
    additionalContext: `This call has failed ${count} times with the same error, so the last fixes did not touch the cause. Do not repeat it. Name the assumption the fixes shared, test that assumption with a different observation, or hand back with what you know. After ${limit * 2} failures it needs the user's approval.`,
  })
}

function onStop({input, root, session, config, isAntigravity}) {
  if (isAntigravity) {
    if (input.continuationActive || input.fullyIdle === false) return null
    if (input.terminationReason && input.terminationReason !== 'NO_TOOL_CALL') return null
  } else {
    if (input.stop_hook_active || (input.background_tasks ?? []).length > 0) return null
    if ((input.last_assistant_message ?? '').trimEnd().endsWith('?')) return null
  }
  if (config.checks.fast.length + config.checks.full.length === 0) return null
  const tree = treeHash(root)
  const untouched = [session.data.startTree, git(root, ['rev-parse', `origin/${defaultBranch(root)}^{tree}`])]
  if (!tree || !session.data.startTree || untouched.includes(tree) || session.data.nudged === tree) return null
  if (receipt(root, tree)?.ok) return null
  session.save({nudged: tree})
  return {
    decision: isAntigravity ? 'continue' : 'block',
    reason: `Files changed and no check has passed on this version. If the work is finished, run \`${GATE} fast\` (or \`full\` on the committed tree before a pull request) and report the result. If it is not finished or cannot be checked here, say so plainly and stop.`,
  }
}

const HANDLERS = {
  SessionStart: onSessionStart,
  UserPromptSubmit: onUserPromptSubmit,
  PreToolUse: onPreToolUse,
  PostToolUse: onPostToolUse,
  PostToolUseFailure: onPostToolUseFailure,
  Stop: onStop,
}

function main() {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'))
  const isAntigravity = Boolean(input.hookEventName)
  const event = input.hookEventName ?? input.hook_event_name
  const handler = HANDLERS[event]
  const root = handler && repoRoot(input.cwd ?? process.cwd())
  if (!root) return
  const sessionId = input.conversationId ?? input.session_id
  const output = handler({input, root, session: new Session(root, sessionId), config: loadConfig(root), isAntigravity})
  if (output) process.stdout.write(JSON.stringify(output))
}

try {
  main()
} catch (error) {
  process.stderr.write(`agent kit hook skipped: ${error.message}\n`)
}
