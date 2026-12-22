#!/usr/bin/env node
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import {fileURLToPath} from 'node:url'

const KIT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kit')
const MANIFEST = path.join(KIT, 'manifest.json')

function filesIn(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(directory, entry.name)
    return entry.isDirectory() ? filesIn(file) : [file]
  })
}

function digest(manifest) {
  const hash = createHash('sha256').update(JSON.stringify({...manifest, version: '', digest: ''}))
  for (const file of filesIn(KIT).filter(name => name !== MANIFEST).sort()) {
    hash.update(`\0${path.relative(KIT, file)}\0`).update(fs.readFileSync(file))
  }
  return hash.digest('hex')
}

function bump(version, part) {
  const [major, minor, patch] = version.split('.').map(Number)
  if (part === 'major') return `${major + 1}.0.0`
  return part === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`
}

const [command] = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
const current = digest(manifest)

if (command === '--check') {
  const settled = manifest.digest === current
  process.stdout.write(settled ? `Agent kit ${manifest.version} is released as it stands.\n` : 'The kit changed since its last release. Run: node scripts/release.mjs <major|minor|patch>\n')
  process.exitCode = settled ? 0 : 1
} else if (['major', 'minor', 'patch', 'same'].includes(command)) {
  const version = command === 'same' ? manifest.version : bump(manifest.version, command)
  fs.writeFileSync(MANIFEST, `${JSON.stringify({...manifest, version, digest: current}, null, 2)}\n`)
  process.stdout.write(`Agent kit ${version} (${current.slice(0, 12)})\n`)
} else {
  process.stdout.write('Usage: node scripts/release.mjs major | minor | patch | same | --check\n')
  process.exitCode = 2
}
