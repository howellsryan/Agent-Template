import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {test} from 'node:test'
import {run, TEMPLATE} from './helpers.mjs'

const KIT = path.join(TEMPLATE, 'kit')
const text = file => fs.readFileSync(path.join(KIT, file), 'utf8')
const roles = JSON.parse(text('agents/roles.json'))
const manifest = JSON.parse(text('manifest.json'))
const skills = Object.keys(manifest.packs).flatMap(pack => fs.readdirSync(path.join(KIT, 'packs', pack, 'skills'))
  .map(name => ({pack, name, body: text(`packs/${pack}/skills/${name}/SKILL.md`), dir: path.join(KIT, 'packs', pack, 'skills', name)})))
const own = skills.filter(skill => skill.pack === 'core')

test('the always-on block stays small', () => {
  assert.ok(Buffer.byteLength(text('block.md')) < 4500)
})

test('core skills are focused and say when not to use them', () => {
  for (const {name, body} of own) {
    const description = /^description: (.+)$/m.exec(body)[1]
    assert.ok(Buffer.byteLength(body) < 5000, `${name} is too long`)
    assert.ok(description.length <= 200, `${name} has a long description`)
    assert.match(description, /^Use /, name)
    assert.match(description, /\bNot (for|needed)\b/, name)
  }
})

test('each skill folder matches its declared name', () => {
  for (const {name, body} of skills) assert.match(body, new RegExp(`^name: ${name}$`, 'm'))
})

test('skill frontmatter is plain YAML that every host can read', () => {
  for (const {name, body} of skills) {
    const lines = /^---\n([\s\S]*?)\n---\n/.exec(body)[1].split('\n').filter(line => /^[\w-]+: /.test(line))
    for (const line of lines) {
      const value = line.slice(line.indexOf(': ') + 2)
      if (!/^["']/.test(value)) assert.ok(!/: | #|^[[{&*!%@`|>]/.test(value), `${name}: ${line}`)
    }
  }
})

test('relative links inside skills resolve', () => {
  for (const {name, body, dir} of skills) {
    for (const [, target] of body.matchAll(/\]\((?!https?:|#)([^)#]+)/g)) {
      assert.ok(fs.existsSync(path.join(dir, target)), `${name}: ${target}`)
    }
  }
})

test('the guidance names only roles, skills and commands that exist', () => {
  const known = new Set([...Object.keys(roles), ...own.map(skill => skill.name)])
  const guidance = [text('block.md'), ...own.map(skill => skill.body)].join('\n')
  const named = [...guidance.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map(match => match[1])
  const other = new Set(['fast', 'full', 'noqa', 'eslint-disable'])
  assert.deepEqual(named.filter(name => !known.has(name) && !other.has(name)), [])
})

test('every role has a bounded, host-valid definition', () => {
  for (const [name, role] of Object.entries(roles)) {
    assert.ok(fs.existsSync(path.join(KIT, 'agents', `${name}.md`)), name)
    assert.ok(role.claude.maxTurns <= 80, name)
    assert.ok(['haiku', 'sonnet', 'opus'].includes(role.claude.model), name)
    assert.ok(['inherit', 'pro', 'flash', 'flash_lite'].includes(role.antigravity.model), name)
  }
})

test('vendored skills carry their licence', () => {
  for (const {name, dir} of skills.filter(skill => skill.pack === 'design')) {
    assert.ok(fs.existsSync(path.join(dir, 'LICENSE.txt')), name)
  }
})

test('the release digest is current', () => {
  const result = run('node', ['scripts/release.mjs', '--check'], TEMPLATE)
  assert.equal(result.status, 0, result.output)
})

test('the runtime imports every Node global it uses, so strict linters accept it', () => {
  const globals = ['Buffer', 'process', 'setTimeout', 'clearTimeout', 'setInterval', 'URL', 'TextDecoder', 'structuredClone', 'require', '__dirname']
  const files = ['gate.mjs', 'hook.mjs', 'kit.mjs', 'record.mjs', ...fs.readdirSync(path.join(KIT, 'runtime/lib')).map(name => `lib/${name}`)]
  for (const file of files) {
    const lines = text(`runtime/${file}`).split('\n')
    const imports = lines.filter(line => /^import |^\S.* from '/.test(line)).join('\n')
    const code = lines.filter(line => !/^import /.test(line)).join('\n').replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    for (const name of globals) {
      if (new RegExp(`(?<![.\\w$])${name}\\b(?!\\s*:)`).test(code)) assert.match(imports, new RegExp(`\\b${name}\\b`), `${file} uses ${name}`)
    }
  }
})
