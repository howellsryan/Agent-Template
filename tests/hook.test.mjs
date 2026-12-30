import assert from 'node:assert/strict'
import {after, before, describe, test} from 'node:test'
import {gitIn, Repo} from './helpers.mjs'

describe('command guard', () => {
  let repo
  before(() => {
    repo = new Repo().install({guard: {ask: ['^npm run seed\\b']}})
  })
  after(() => repo.dispose())

  const expectations = {
    none: [
      'git push -u origin topic',
      'git push --force-with-lease origin topic',
      'git reset --hard HEAD~1',
      'git clean -n',
      'gh pr view 3',
      'gh api repos/acme/app/pulls',
      'wrangler deploy --dry-run',
      'wrangler d1 migrations list DB --remote',
      'npm run deploy:preview',
      'rm -rf dist node_modules/.cache',
      'grep -rn "git push --force" docs',
      'git commit -m "explain --no-verify"',
      'gh api repos/other/place/pulls -X POST -f title=x',
    ],
    ask: [
      'git push origin main',
      'git push origin HEAD:main',
      'git push origin --delete topic',
      'gh pr merge 12 --squash',
      'gh api -X PUT repos/acme/app/pulls/3/merge',
      'npx wrangler deploy',
      'cd worker && pnpm exec wrangler secret put KEY',
      'wrangler d1 execute DB --remote --command "drop table x"',
      'npm run deploy',
      'npm run seed -- --all',
    ],
    deny: [
      'git push --force origin topic',
      'git push origin +topic',
      'git commit --no-verify -m x',
      'git commit -nm x',
      'git clean -fd',
      'rm -rf ~/',
      'bash -c "rm -rf /"',
      'gh pr create --title x',
      'gh api repos/acme/app/pulls -X POST -f title=x',
      'gh api repos/acme/app/pulls -f title=x',
    ],
  }
  for (const [decision, commands] of Object.entries(expectations)) {
    for (const command of commands) {
      test(`${decision}: ${command}`, () => assert.equal(repo.bash(command), decision))
    }
  }

  test('protects uncommitted work from a hard reset', () => {
    repo.write('README.md', '# Edited\n')
    assert.equal(repo.bash('git reset --hard'), 'deny')
    gitIn(repo.dir, 'checkout', 'README.md')
  })

  test('asks before pushing the default branch by its current name', () => {
    gitIn(repo.dir, 'checkout', '--quiet', 'main')
    assert.equal(repo.bash('git push'), 'ask')
    gitIn(repo.dir, 'checkout', '--quiet', 'topic')
  })
})

describe('session hooks', () => {
  let repo
  before(() => {
    repo = new Repo().install({limits: {spawns: 3}})
  })
  after(() => repo.dispose())

  test('opens a pull request only after a full gate on the committed version', () => {
    repo.write('a.txt', 'one\n')
    repo.commit()
    assert.equal(repo.bash('gh pr create'), 'deny')
    assert.equal(repo.gate('fast').status, 0)
    assert.equal(repo.bash('gh pr create'), 'deny')
    assert.equal(repo.gate('full').status, 0)
    assert.equal(repo.bash('gh pr create'), 'none')
    assert.equal(repo.hook('PreToolUse', {tool_name: 'mcp__github__create_pull_request', tool_input: {}}).json, null)
    repo.write('a.txt', 'two\n')
    repo.commit()
    assert.equal(repo.bash('gh pr create'), 'deny')
    assert.equal(repo.gate('waive', '--reason', 'needs a phone').status, 0)
    assert.equal(repo.bash('gh pr create'), 'none')
  })

  test('nudges once per version when changed files were never checked', () => {
    const session = {session_id: 'stop'}
    const stop = fields => repo.hook('Stop', {...session, last_assistant_message: 'Done.', ...fields}).json
    repo.hook('SessionStart', {...session, source: 'startup'})
    assert.equal(stop(), null)
    repo.write('b.txt', 'one\n')
    assert.equal(stop({last_assistant_message: 'Which one?'}), null)
    assert.equal(stop({background_tasks: [{id: '1'}]}), null)
    assert.equal(stop().decision, 'block')
    assert.equal(stop(), null)
    repo.write('b.txt', 'two\n')
    assert.equal(repo.gate('fast').status, 0)
    assert.equal(stop(), null)
  })

  test('steers at the third identical failure and needs approval after the sixth, however the call is described', () => {
    let attempt = 0
    const fail = error => {
      attempt += 1
      const input = {command: 'npm test', description: `Attempt ${attempt}`}
      return repo.hook('PostToolUseFailure', {session_id: 'loop', tool_name: 'Bash', tool_input: input, error}).json
    }
    assert.equal(fail('Exit code 1\n3 failed in 1.2s'), null)
    assert.equal(fail('Exit code 1\n3 failed in 1.9s'), null)
    assert.match(fail('Exit code 1\n3 failed in 2.0s').hookSpecificOutput.additionalContext, /failed 3 times/)
    fail('Exit code 1\n3 failed in 2.0s')
    fail('Exit code 1\n3 failed in 2.0s')
    assert.equal(repo.bash('npm test', {session_id: 'loop'}), 'none')
    fail('Exit code 1\n3 failed in 2.0s')
    assert.equal(repo.bash('npm test', {session_id: 'loop'}), 'ask')
    assert.equal(repo.bash('npm run lint', {session_id: 'loop'}), 'none')
    repo.hook('UserPromptSubmit', {session_id: 'loop', prompt: 'try again'})
    assert.equal(repo.bash('npm test', {session_id: 'loop'}), 'none')
  })

  test('starts counting again after a different error or a success', () => {
    const call = {session_id: 'clear', tool_name: 'Bash', tool_input: {command: 'make'}}
    const fail = error => repo.hook('PostToolUseFailure', {...call, error}).json
    fail('one')
    fail('one')
    assert.equal(fail('another'), null)
    fail('another')
    repo.hook('PostToolUse', call)
    assert.equal(fail('another'), null)
  })

  test('asks at the subagent limit and forgets the count at the next request', () => {
    const spawn = type => repo.hook('PreToolUse', {session_id: 'spawn', tool_name: 'Agent', tool_input: {subagent_type: type}}).json
    spawn('scout')
    spawn('web-fetch')
    assert.equal(spawn('scout'), null)
    assert.equal(spawn('build').hookSpecificOutput.permissionDecision, 'ask')
    repo.hook('UserPromptSubmit', {session_id: 'spawn', prompt: 'next'})
    assert.equal(spawn('scout'), null)
  })

  test('brings working notes back after compaction, not at a fresh start', () => {
    assert.equal(repo.installed('kit.mjs', ['note'], 'Next: ship it').status, 0)
    assert.equal(repo.hook('SessionStart', {source: 'startup'}).json, null)
    assert.match(repo.hook('SessionStart', {source: 'compact'}).json.hookSpecificOutput.additionalContext, /ship it/)
  })

  test('never blocks work when the hook itself breaks', () => {
    const result = repo.installed('hook.mjs', [], 'not json')
    assert.equal(result.status, 0)
    assert.equal(result.stdout, '')
  })
})

describe('antigravity hooks', () => {
  let repo
  before(() => {
    repo = new Repo().install({limits: {spawns: 3, sameFailure: 2}})
  })
  after(() => repo.dispose())

  const agy = (event, fields = {}) => {
    const input = JSON.stringify({conversationId: 'c1', cwd: repo.dir, hookEventName: event, ...fields})
    const result = repo.installed('hook.mjs', [], input)
    return {...result, json: result.stdout ? JSON.parse(result.stdout) : null}
  }

  test('guards commands and PR creation using strict Antigravity PreToolUse output', () => {
    const cmd = CommandLine => agy('PreToolUse', {toolCall: {id: '1', name: 'run_command', args: {CommandLine, Cwd: repo.dir}}}).json
    assert.equal(cmd('git push --force origin topic').decision, 'deny')
    assert.equal(cmd('git push origin main').decision, 'ask')
    assert.equal(cmd('git push -u origin topic'), null)

    repo.write('agy.txt', 'one\n')
    repo.commit()
    assert.equal(cmd('gh pr create --title x').decision, 'deny')
    assert.equal(repo.gate('full').status, 0)
    assert.equal(cmd('gh pr create --title x'), null)
  })

  test('counts invoke_subagent batches and repeated run_command errors in Antigravity', () => {
    const spawn = count => agy('PreToolUse', {
      conversationId: 'c-spawn',
      toolCall: {id: '1', name: 'invoke_subagent', args: {Subagents: Array.from({length: count}, () => ({TypeName: 'build'}))}},
    }).json
    assert.equal(spawn(2), null)
    assert.equal(spawn(1).decision, 'ask')

    const call = {conversationId: 'c-fail', toolCall: {id: '2', name: 'run_command', args: {CommandLine: 'npm test', Cwd: repo.dir}}}
    for (let i = 0; i < 4; i += 1) assert.equal(agy('PostToolUse', {...call, error: 'exit status 1'}).json, null)
    assert.equal(agy('PreToolUse', call).json.decision, 'ask')
    assert.equal(agy('PostToolUse', call).json, null)
    assert.equal(agy('PreToolUse', call).json, null)
  })

  test('nudges once with continue on unverified Stop in Antigravity', () => {
    agy('SessionStart', {conversationId: 'c-stop'})
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'NO_TOOL_CALL', fullyIdle: true}).json, null)
    repo.write('agy-stop.txt', 'unverified\n')
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'USER_CANCELED', fullyIdle: true}).json, null)
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'NO_TOOL_CALL', fullyIdle: false}).json, null)
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, continuationActive: true}).json, null)
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'NO_TOOL_CALL', fullyIdle: true}).json.decision, 'continue')
    assert.equal(agy('Stop', {conversationId: 'c-stop', terminationReason: 'NO_TOOL_CALL', fullyIdle: true}).json, null)
  })
})

