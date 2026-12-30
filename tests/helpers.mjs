import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {fileURLToPath} from 'node:url'

export const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const RUNTIME = path.join(TEMPLATE, 'kit', 'runtime')

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
}

export function run(command, args, cwd, input, env) {
  const result = spawnSync(command, args, {cwd, encoding: 'utf8', input: input ?? '', env: {...ENV, ...env}})
  return {status: result.status, output: `${result.stdout}${result.stderr}`, stdout: result.stdout}
}

export function gitIn(cwd, ...args) {
  const result = run('git', args, cwd)
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.output}`)
  return result.stdout.trim()
}

export class Repo {
  constructor() {
    this.env = {}
    this.home = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-kit-test-'))
    this.dir = path.join(this.home, 'work')
    const remote = path.join(this.home, 'acme', 'app.git')
    fs.mkdirSync(remote, {recursive: true})
    gitIn(remote, 'init', '--quiet', '--bare', '--initial-branch=main')
    gitIn(this.home, 'init', '--quiet', '--initial-branch=main', this.dir)
    gitIn(this.dir, 'remote', 'add', 'origin', remote)
    this.write('README.md', '# App\n')
    this.commit('Start')
    gitIn(this.dir, 'push', '--quiet', '-u', 'origin', 'main')
    gitIn(this.dir, 'checkout', '--quiet', '-b', 'topic')
  }

  write(name, content) {
    const file = path.join(this.dir, name)
    fs.mkdirSync(path.dirname(file), {recursive: true})
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  }

  read(name) {
    return fs.readFileSync(path.join(this.dir, name), 'utf8')
  }

  exists(name) {
    return fs.existsSync(path.join(this.dir, name))
  }

  remove(name) {
    fs.rmSync(path.join(this.dir, name), {recursive: true, force: true})
  }

  commit(message = 'Change') {
    gitIn(this.dir, 'add', '--all')
    gitIn(this.dir, 'commit', '--quiet', '-m', message)
  }

  publish() {
    this.commit('Baseline')
    gitIn(this.dir, 'push', '--quiet', 'origin', 'HEAD:main')
    gitIn(this.dir, 'fetch', '--quiet', 'origin')
    gitIn(this.dir, 'branch', '--force', 'main', 'origin/main')
  }

  kit(...args) {
    return run('node', [path.join(RUNTIME, 'kit.mjs'), ...args], this.dir)
  }

  install({checks = {fast: ['true'], full: ['true']}, ...config} = {}) {
    this.write('.agents/kit.json', {packs: ['core'], checks, ...config})
    this.write('.agents/project.md', '# Project profile\n\n## Commands\n\n## Proof\n\n## High-risk areas\n\n## Where things live\n\n## Delivery\n')
    const result = this.kit('init', '--to', this.dir)
    if (result.status !== 0) throw new Error(result.output)
    this.publish()
    return this
  }

  configure(config) {
    this.write('.agents/kit.json', {packs: ['core'], checks: {fast: ['true'], full: ['true']}, ...config})
    this.publish()
  }

  installed(script, args, input) {
    return run('node', [path.join('.agents', 'kit', script), ...args], this.dir, input, this.env)
  }

  gate(...args) {
    return this.installed('gate.mjs', args)
  }

  hook(event, fields = {}) {
    const input = JSON.stringify({session_id: 's1', cwd: this.dir, hook_event_name: event, ...fields})
    const result = this.installed('hook.mjs', [], input)
    return {...result, json: result.stdout ? JSON.parse(result.stdout) : null}
  }

  bash(command, fields = {}) {
    const {json} = this.hook('PreToolUse', {tool_name: 'Bash', tool_input: {command}, ...fields})
    return json?.hookSpecificOutput?.permissionDecision ?? 'none'
  }

  events() {
    const file = path.join(this.dir, '.git', 'agent-kit', 'events.jsonl')
    if (!fs.existsSync(file)) return []
    return fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line))
  }

  dispose() {
    fs.rmSync(this.home, {recursive: true, force: true})
  }
}
