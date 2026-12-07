/**
 * Load `lib/index.js` with its one external import redirected to the local stub.
 *
 * `@deepseek-ai/dsh-mcp-client` is provided by the harness at runtime and is not
 * installed here, so importing the plugin directly from a test would fail with
 * MODULE_NOT_FOUND. The rewrite is textual and asserted, so a future edit to that
 * import line fails loudly instead of silently testing a stale copy.
 */
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const specifier = '@deepseek-ai/dsh-mcp-client'
const here = fileURLToPath(new URL('.', import.meta.url))
const sourcePath = join(here, '..', '..', 'lib', 'index.js')
const stubPath = join(here, 'mcp-client-stub.mjs')

const source = await readFile(sourcePath, 'utf8')
const needle = `from '${specifier}'`
if (!source.includes(needle)) {
  throw new Error(
    `lib/index.js no longer imports ${specifier}; update test/support/loaded-plugin.mjs`,
  )
}

const patched = source.replace(needle, `from ${JSON.stringify(pathToFileURL(stubPath).href)}`)
const dir = await mkdtemp(join(tmpdir(), 'dsh-voicestudio-connect-test-'))
const target = join(dir, 'index.mjs')
await writeFile(target, patched, 'utf8')

const loaded = await import(pathToFileURL(target).href)
await rm(dir, { recursive: true, force: true })

export const { apply, defaultPort, inject, isLoopback, name, normalizeUrl, resolveUrl } = loaded
