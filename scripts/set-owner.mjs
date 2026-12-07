/**
 * Replace the `OWNER` placeholder with a real GitHub account.
 *
 * The repository URL, homepage, issue tracker and the two install snippets all
 * embed the owner name, and a wrong one is only discovered after publishing. This
 * rewrites every occurrence in place so the placeholder cannot survive a release.
 *
 * Usage: `node scripts/set-owner.mjs <github-user-or-org>`
 */
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLACEHOLDER = 'OWNER'
const root = fileURLToPath(new URL('..', import.meta.url))
// PUBLISHING.md is deliberately absent: it documents the placeholder and tells the
// reader to run this script, so replacing the word there would erase its meaning.
const targets = [
  'package.json',
  'README.md',
  'README.zh.md',
  'market/dsh-voicestudio-connect.yml',
]

const owner = process.argv[2]

if (!owner) {
  console.error('usage: node scripts/set-owner.mjs <github-user-or-org>')
  process.exit(1)
}

// GitHub logins are alphanumerics and single hyphens, at most 39 characters, and
// cannot start or end with a hyphen.
if (!/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(owner)) {
  console.error(`not a valid GitHub login: ${owner}`)
  process.exit(1)
}

let changed = 0

for (const relative of targets) {
  const path = join(root, relative)
  const source = await readFile(path, 'utf8')
  if (!source.includes(PLACEHOLDER)) {
    console.log(`skip  ${relative} (no placeholder)`)
    continue
  }
  const count = source.split(PLACEHOLDER).length - 1
  await writeFile(path, source.split(PLACEHOLDER).join(owner), 'utf8')
  changed += count
  console.log(`write ${relative} (${count} occurrence${count === 1 ? '' : 's'})`)
}

if (changed === 0) {
  console.log('nothing to do')
} else {
  console.log(`\n${changed} placeholder${changed === 1 ? '' : 's'} replaced with "${owner}".`)
}
