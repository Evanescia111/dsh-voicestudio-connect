/**
 * Contract tests for the endpoint resolution in `lib/index.js`.
 *
 * Run with `node --test test/` (no dependencies). The module under test imports
 * `@deepseek-ai/dsh-mcp-client`, which only resolves inside a running harness, so
 * `test/support/mcp-client-stub.mjs` is substituted instead: it records the config
 * that `apply` forwards, which is exactly what these tests assert on.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  apply,
  defaultPort,
  inject,
  isLoopback,
  name,
  normalizeUrl,
  resolveUrl,
} from '../test/support/loaded-plugin.mjs'
import { recordedConfig } from '../test/support/mcp-client-stub.mjs'

test('exports the metadata the loader needs', () => {
  assert.equal(name, 'voicestudio-mcp')
  assert.deepEqual(inject, ['tools'])
})

test('normalizeUrl enforces the trailing slash the MCP mount requires', () => {
  assert.equal(normalizeUrl('http://host:3900/mcp'), 'http://host:3900/mcp/')
  assert.equal(normalizeUrl('http://host:3900/mcp/'), 'http://host:3900/mcp/')
  assert.equal(normalizeUrl('  http://host:3900/mcp/  '), 'http://host:3900/mcp/')
})

test('normalizeUrl rejects empty input', () => {
  assert.equal(normalizeUrl(''), undefined)
  assert.equal(normalizeUrl('   '), undefined)
  assert.equal(normalizeUrl(null), undefined)
  assert.equal(normalizeUrl(undefined), undefined)
})

test('defaultPort falls back to 3900 unless OMNIVOICE_PORT is a usable port', () => {
  assert.equal(defaultPort({}), 3900)
  assert.equal(defaultPort({ OMNIVOICE_PORT: '4123' }), 4123)
  assert.equal(defaultPort({ OMNIVOICE_PORT: 'abc' }), 3900)
  assert.equal(defaultPort({ OMNIVOICE_PORT: '0' }), 3900)
  assert.equal(defaultPort({ OMNIVOICE_PORT: '65536' }), 3900)
})

test('resolveUrl prefers explicit, then VOICESTUDIO_MCP_URL, then OMNIVOICE_PORT', () => {
  const env = { VOICESTUDIO_MCP_URL: 'http://envhost:8/x', OMNIVOICE_PORT: '5000' }
  assert.equal(resolveUrl('http://explicit:7/custom', env), 'http://explicit:7/custom/')
  assert.equal(resolveUrl(undefined, env), 'http://envhost:8/x/')
  assert.equal(resolveUrl(undefined, { OMNIVOICE_PORT: '5000' }), 'http://127.0.0.1:5000/mcp/')
  assert.equal(resolveUrl(undefined, {}), 'http://127.0.0.1:3900/mcp/')
})

test('resolveUrl skips blank overrides instead of failing', () => {
  assert.equal(
    resolveUrl('   ', { VOICESTUDIO_MCP_URL: 'http://envhost:8/x' }),
    'http://envhost:8/x/',
  )
})

test('isLoopback recognises every loopback spelling and rejects the rest', () => {
  assert.equal(isLoopback('http://127.0.0.1:3900/mcp/'), true)
  assert.equal(isLoopback('http://127.1.2.3:3900/mcp/'), true)
  assert.equal(isLoopback('http://localhost:3900/mcp/'), true)
  assert.equal(isLoopback('http://[::1]:3900/mcp/'), true)
  assert.equal(isLoopback('http://192.168.1.9:3900/mcp/'), false)
  assert.equal(isLoopback('http://example.com/mcp/'), false)
  assert.equal(isLoopback('not a url'), false)
})

test('apply forwards a complete streamable-http config by default', async () => {
  await apply({}, {})
  const config = recordedConfig()
  assert.equal(config.transport, 'streamable-http')
  assert.equal(config.serverName, 'voicestudio')
  assert.equal(config.url, 'http://127.0.0.1:3900/mcp/')
  assert.equal(config.headers['X-OmniVoice-Client-Id'], 'dsh')
  assert.equal(config.failOnStartupError, false)
  assert.equal(config.toolCallTimeoutMs, 600_000)
  assert.equal(config.reconnect.enabled, true)
})

test('apply lets an override win without dropping the client header', async () => {
  await apply(
    {},
    {
      serverName: 'vs2',
      url: 'http://127.0.0.1:4123/mcp',
      headers: { 'X-Extra': 'v' },
      toolCallTimeoutMs: 1000,
    },
  )
  const config = recordedConfig()
  assert.equal(config.serverName, 'vs2')
  assert.equal(config.url, 'http://127.0.0.1:4123/mcp/')
  assert.equal(config.headers['X-Extra'], 'v')
  assert.equal(config.headers['X-OmniVoice-Client-Id'], 'dsh')
  assert.equal(config.toolCallTimeoutMs, 1000)
})

test('apply tolerates a missing config object', async () => {
  await apply({})
  assert.equal(recordedConfig().serverName, 'voicestudio')
})
