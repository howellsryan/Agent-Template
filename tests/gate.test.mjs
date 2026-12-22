import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {afterEach, beforeEach, test} from 'node:test'
import {gitIn, Repo} from './helpers.mjs'

let repo
beforeEach(() => {
  repo = new Repo()
})
afterEach(() => repo.dispose())

const FAKE_KEY = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('')
const SUPPRESSION = ['// eslint', 'disable-next-line'].join('-')

test('reuses a pass for the same version and accepts full for fast', () => {
  repo.install({checks: {fast: ['echo run >> ../fast'], full: ['echo run >> ../full']}})
  assert.equal(repo.gate('full').status, 0)
  assert.match(repo.gate('full').output, /already passed/)
  assert.match(repo.gate('fast').output, /already passed/)
  repo.write('new.txt', 'x')
  assert.match(repo.gate('fast').output, /PASS {2}echo run/)
})

test('a pass survives committing the same content', () => {
  repo.install()
  repo.write('new.txt', 'x')
  assert.equal(repo.gate('full').status, 0)
  repo.commit()
  assert.match(repo.gate('full').output, /already passed/)
})

test('runs every check, shows only the lines that matter and keeps the log', () => {
  repo.install({checks: {fast: [], full: [
    {name: 'noisy', run: 'for i in $(seq 400); do echo "line $i"; done; echo "Error: broken thing"; for i in $(seq 40); do echo "after $i"; done; exit 3'},
    {name: 'quiet', run: 'true'},
  ]}})
  const result = repo.gate('full')
  assert.equal(result.status, 1)
  assert.match(result.output, /FAIL {2}noisy \(exit 3/)
  assert.match(result.output, /Error: broken thing/)
  assert.doesNotMatch(result.output, /line 200/)
  assert.match(result.output, /PASS {2}quiet/)
  assert.match(result.output, /noisy\.log/)
})

test('finishes and records the pass when its reader stops early', () => {
  repo.install({checks: {fast: [], full: ['sleep 0.3', 'sleep 0.2']}})
  const result = spawnSync('bash', ['-c', `"${process.execPath}" .agents/kit/gate.mjs full | true`], {cwd: repo.dir, encoding: 'utf8'})
  assert.equal(result.stderr, '')
  assert.match(repo.gate('full').output, /already passed/)
})

test('skips checks whose paths did not change', () => {
  repo.install({checks: {fast: [], full: [{name: 'web', run: 'false', paths: ['web/**']}, {name: 'all', run: 'true'}]}})
  repo.write('api/x.js', '')
  assert.match(repo.gate('full').output, /SKIP {2}web/)
  repo.write('web/deep/x.js', '')
  assert.match(repo.gate('full').output, /FAIL {2}web/)
})

test('kills a check that runs past its limit', () => {
  repo.install({checks: {fast: [], full: [{name: 'hang', run: 'sleep 30', minutes: 0.01}]}})
  assert.match(repo.gate('full').output, /timed out/)
})

test('refuses to rerun a failed version, then demands new approaches, then stops', () => {
  repo.install({checks: {fast: [], full: ['false']}, limits: {gateRounds: 2, newApproaches: 1}})
  const attempt = (name, ...args) => {
    repo.write('attempt.txt', name)
    return repo.gate('full', ...args)
  }
  assert.match(attempt('1').output, /gate failed/)
  assert.match(repo.gate('full').output, /already failed/)
  assert.match(attempt('2').output, /gate failed/)
  assert.match(attempt('3').output, /STOP {2}2 full runs in a row/)
  assert.match(attempt('3', '--new-approach', 'the parser, not the lexer').output, /gate failed/)
  assert.match(attempt('4').output, /gate failed/)
  assert.match(attempt('5', '--new-approach', 'again').output, /Hand back to the user/)
  assert.equal(repo.gate('reset', '--reason', 'user chose option B').status, 0)
  assert.match(attempt('6').output, /gate failed/)
})

test('waiving and resetting need a reason', () => {
  repo.install()
  assert.equal(repo.gate('waive').status, 2)
  assert.equal(repo.gate('reset').status, 2)
})

test('flags suppressions, skipped tests, deleted tests, secrets and conflict markers', () => {
  repo.write('tests/old.test.js', 'test("old", () => {})\n')
  repo.install()
  repo.remove('tests/old.test.js')
  repo.write('src/a.js', `${SUPPRESSION}\nconst key = '${FAKE_KEY}'\n${'<'.repeat(7)} HEAD\n`)
  repo.write('tests/new.test.js', ['test', 'skip("later", () => {})\n'].join('.'))
  const {output, status} = repo.gate('fast')
  assert.equal(status, 1)
  for (const expected of ['suppression: src/a.js:1', 'secret: src/a.js:2', 'conflict-marker: src/a.js:3', 'skipped-test: tests/new.test.js:1', 'deleted-test: tests/old.test.js']) {
    assert.ok(output.includes(expected), `${expected} in ${output}`)
  }
})

test('leaves prose, moved lines and reasoned exceptions alone', () => {
  repo.write('src/a.js', `${SUPPRESSION}\nrun()\n`)
  repo.install({guard: {allow: [{rule: 'suppression', path: 'vendor/**', reason: 'generated upstream'}]}})
  repo.remove('src/a.js')
  repo.write('src/b.js', `start()\n${SUPPRESSION}\nrun()\n`)
  repo.write('docs/guide.md', `${SUPPRESSION}\n`)
  repo.write('vendor/x.js', `${SUPPRESSION}\n`)
  assert.equal(repo.gate('fast').status, 0)
})

test('mentions added comment lines without failing', () => {
  repo.install()
  repo.write('src/a.js', '// explain\nrun()\n')
  const {output, status} = repo.gate('fast')
  assert.equal(status, 0)
  assert.match(output, /1 comment line\(s\) added.*src\/a\.js:1/)
})

test('leaves the index and working tree as they were', () => {
  repo.install()
  repo.write('staged.txt', 'a')
  gitIn(repo.dir, 'add', 'staged.txt')
  repo.write('loose.txt', 'b')
  const before = gitIn(repo.dir, 'status', '--short')
  repo.gate('full')
  assert.equal(gitIn(repo.dir, 'status', '--short'), before)
})
