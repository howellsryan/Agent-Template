import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {afterEach, beforeEach, test} from 'node:test'
import {Repo, run, TEMPLATE} from './helpers.mjs'

let repo
beforeEach(() => {
  repo = new Repo()
})
afterEach(() => repo.dispose())

const check = () => repo.installed('kit.mjs', ['check'])

test('installs roles, skills, links, hooks and the guidance block', () => {
  repo.write('AGENTS.md', '# App guide\n\nOur own rule.\n')
  repo.write('.claude/settings.json', {model: 'sonnet', hooks: {Stop: [{hooks: [{type: 'command', command: 'mine'}]}]}})
  repo.write('.agents/hooks.json', {'my-hook': {Stop: [{type: 'command', command: 'mine'}]}})
  repo.install()
  assert.equal(check().status, 0, check().output)
  assert.match(repo.read('AGENTS.md'), /^# App guide\n\n<!-- agent-kit:start[\s\S]+agent-kit:end -->\n\nOur own rule\.\n$/)
  assert.match(repo.read('.claude/agents/scout.md'), /^---\nname: scout\n/)
  assert.match(repo.read('.agents/agents/scout.md'), /model: flash_lite/)
  assert.match(repo.read('.agents/agents/build.md'), /model: flash/)
  assert.match(repo.read('.agents/agents/verify.md'), /model: flash/)
  assert.match(repo.read('.claude/agents/build.md'), /model: sonnet/)
  assert.match(repo.read('.claude/agents/verify.md'), /model: sonnet/)
  assert.ok(!repo.exists('.agents/agents/reviewer.md'))
  assert.ok(!repo.exists('.claude/agents/reviewer.md'))
  assert.match(repo.read('.claude/skills/plan-gate/SKILL.md'), /name: plan-gate/)
  const settings = JSON.parse(repo.read('.claude/settings.json'))
  assert.equal(settings.model, 'sonnet')
  assert.equal(settings.worktree.baseRef, 'head')
  assert.deepEqual(settings.hooks.Stop.map(entry => entry.hooks[0].command.includes('hook.mjs')), [false, true])
  const agyHooks = JSON.parse(repo.read('.agents/hooks.json'))
  assert.ok(agyHooks['my-hook'])
  assert.equal(agyHooks['agent-kit'].PreToolUse[0].hooks[0].command, 'node ./kit/hook.mjs')
})

test('installing twice changes nothing', () => {
  repo.install()
  assert.equal(repo.kit('sync', '--to', repo.dir).status, 0)
  assert.equal(run('git', ['status', '--short'], repo.dir).stdout, '')
})

const isGenerated = name => run('git', ['check-attr', 'linguist-generated', '--', name], repo.dir).stdout.trim().endsWith(': true')

test('marks installed copies as generated and leaves the rest visible in review', () => {
  repo.write('.gitattributes', '*.png binary\n')
  repo.install()
  for (const name of ['.agents/kit/gate.mjs', '.agents/kit/lib/diff.mjs', '.agents/agents/scout.md', '.claude/agents/scout.md', '.agents/skills/plan-gate/SKILL.md', '.agents/skills/chief-of-staff/references/briefing.md', '.claude/skills/plan-gate']) {
    assert.ok(isGenerated(name), `${name} is collapsed`)
  }
  for (const name of ['AGENTS.md', '.claude/settings.json', '.agents/hooks.json', '.agents/project.md', '.agents/kit.json', '.agents/kit.lock.json', '.agents/rules/api.md', '.agents/agents/ours.md', '.agents/skills/ours/SKILL.md', '.claude/skills/ours/SKILL.md']) {
    assert.ok(!isGenerated(name), `${name} stays visible`)
  }
  assert.match(repo.read('.gitattributes'), /^\*\.png binary\n\n# agent-kit:start/)
})

test('notices a changed block in .gitattributes and puts it back', () => {
  repo.install()
  repo.write('.gitattributes', '*.png binary\n')
  assert.match(check().output, /\.gitattributes/)
  assert.equal(repo.kit('sync', '--to', repo.dir).status, 0)
  assert.equal(check().status, 0, check().output)
  repo.write('.gitattributes', `${repo.read('.gitattributes').replace('.agents/kit/**', 'src/**')}*.jpg binary\n`)
  assert.match(check().output, /\.gitattributes/)
  assert.equal(repo.kit('sync', '--to', repo.dir).status, 0)
  assert.match(repo.read('.gitattributes'), /^\*\.png binary\n[\s\S]+\*\.jpg binary\n$/)
  assert.ok(!isGenerated('src/app.js'))
})

test('starter text has to be replaced', () => {
  repo.kit('init', '--to', repo.dir)
  const {output, status} = check()
  assert.equal(status, 1)
  assert.match(output, /starter text/)
  assert.match(output, /lists no full checks/)
})

test('notices local edits, missing files, a changed block and leftovers', () => {
  repo.install()
  repo.write('.claude/agents/scout.md', 'mine')
  repo.remove('.agents/skills/no-comments/SKILL.md')
  repo.write('AGENTS.md', repo.read('AGENTS.md').replace('root orchestrator', 'boss'))
  repo.write('.agents/rules/agentic-workflow.md', 'old')
  repo.write('.agents/hooks.json', {})
  const {output, status} = check()
  assert.equal(status, 1)
  for (const expected of ['scout.md was edited', 'no-comments/SKILL.md is missing', 'block in AGENTS.md was edited', 'belongs to an older workflow', '.agents/hooks.json is missing the kit hooks']) {
    assert.ok(output.includes(expected), `${expected} in ${output}`)
  }
})

test('notices broken links in the guidance', () => {
  repo.install()
  repo.write('.agents/rules/api.md', 'See [the guide](../../docs/api.md), [us](https://example.com) and [below](#here).\n')
  assert.match(check().output, /\.agents\/rules\/api\.md links to \.\.\/\.\.\/docs\/api\.md/)
  repo.write('docs/api.md', '# API\n')
  assert.equal(check().status, 0)
})

test('notices when .gitignore would keep the kit out of the repository', () => {
  repo.install()
  repo.write('.gitignore', '.claude/*\n')
  assert.match(check().output, /\.gitignore hides kit files/)
})

test('keeps local edits unless told to replace them', () => {
  repo.install()
  repo.write('.agents/agents/build.md', 'mine')
  const refused = repo.kit('sync', '--to', repo.dir)
  assert.equal(refused.status, 1)
  assert.match(refused.output, /agents\/build\.md/)
  assert.equal(repo.read('.agents/agents/build.md'), 'mine')
  assert.equal(repo.kit('sync', '--to', repo.dir, '--force').status, 0)
  assert.equal(check().status, 0)
})

test('dropping a pack removes its files and links', () => {
  repo.install({packs: ['core', 'design']})
  assert.ok(repo.exists('.claude/skills/frontend-design/SKILL.md'))
  repo.configure({packs: ['core']})
  assert.equal(repo.kit('sync', '--to', repo.dir).status, 0)
  assert.ok(!repo.exists('.agents/skills/frontend-design'))
  assert.throws(() => fs.lstatSync(path.join(repo.dir, '.claude/skills/frontend-design')))
  assert.ok(!isGenerated('.agents/skills/frontend-design/SKILL.md'))
  assert.equal(check().status, 0)
})

test('works when .claude/skills is one link to .agents/skills', () => {
  fs.mkdirSync(path.join(repo.dir, '.claude'))
  fs.symlinkSync('../.agents/skills', path.join(repo.dir, '.claude/skills'))
  repo.install()
  assert.equal(check().status, 0, check().output)
  assert.ok(repo.exists('.claude/skills/plan-gate/SKILL.md'))
})

test('the gate fails when the kit was tampered with', () => {
  repo.install()
  repo.write('.agents/kit/lib/guard.mjs', repo.read('.agents/kit/lib/guard.mjs').replace("'ask'", "'allow'"))
  assert.match(repo.gate('fast').output, /FAIL {2}agent kit/)
})

test('updates from the template repository', () => {
  repo.install()
  const lock = JSON.parse(repo.read('.agents/kit.lock.json'))
  const source = path.join(repo.home, 'template')
  fs.cpSync(path.join(TEMPLATE, 'kit'), path.join(source, 'kit'), {recursive: true})
  fs.cpSync(path.join(TEMPLATE, 'scripts'), path.join(source, 'scripts'), {recursive: true})
  fs.appendFileSync(path.join(source, 'kit/block.md'), '\nA new line.\n')
  const manifest = path.join(source, 'kit/manifest.json')
  fs.writeFileSync(manifest, JSON.stringify({...JSON.parse(fs.readFileSync(manifest, 'utf8')), source}))
  run('node', ['scripts/release.mjs', 'minor'], source)
  run('git', ['init', '--quiet', '--initial-branch=main'], source)
  run('git', ['add', '--all'], source)
  run('git', ['commit', '--quiet', '-m', 'Release'], source)
  repo.write('.agents/kit.lock.json', {...lock, source})

  assert.match(repo.installed('kit.mjs', ['update', '--check']).output, /is available/)
  const updated = repo.installed('kit.mjs', ['update'])
  assert.equal(updated.status, 0, updated.output)
  assert.match(repo.read('AGENTS.md'), /A new line\./)
  assert.equal(check().status, 0, check().output)

  repo.write('.claude/agents/scout.md', 'mine')
  repo.write('.gitattributes', '')
  assert.match(repo.installed('kit.mjs', ['update']).output, /is the latest version/)
  assert.equal(check().status, 1)
  assert.equal(repo.installed('kit.mjs', ['update', '--force']).status, 0)
  assert.equal(check().status, 0, check().output)
})
