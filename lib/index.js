/**
 * dsh-voicestudio-connect — register the VoiceStudio app's built-in MCP server with DSH.
 *
 * VoiceStudio (https://voicestudio.sh) mounts a Streamable HTTP MCP server on its
 * own backend at `/mcp/` as soon as the app starts. This module resolves that
 * endpoint for the current machine and hands it to the stock
 * `@deepseek-ai/dsh-mcp-client`, which publishes the server's tools as
 * `mcp__<serverName>__<tool>`.
 *
 * The endpoint has to be computed rather than declared in the patch: the patch
 * dialect has no environment expansion, VoiceStudio's backend port is movable
 * through `OMNIVOICE_PORT`, and the MCP path requires its trailing slash.
 *
 * @module dsh-voicestudio-connect
 */
import * as mcpClient from '@deepseek-ai/dsh-mcp-client'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'voicestudio-mcp'
/** Services this plugin needs, re-exported from the MCP client it drives. */
export const inject = mcpClient.inject

/** Default tool-server namespace; tools surface as `mcp__voicestudio__<tool>`. */
const DEFAULT_SERVER_NAME = 'voicestudio'
/** VoiceStudio's backend port when `OMNIVOICE_PORT` is unset. */
const DEFAULT_PORT = 3900
/** Synthesis is slow (model load plus generation); the stock 60 s default is too short. */
const DEFAULT_TOOL_CALL_TIMEOUT_MS = 600_000
/** Header VoiceStudio uses to give each client its own remembered voice. */
const CLIENT_HEADER = 'X-OmniVoice-Client-Id'

/**
 * The backend port to assume when nothing overrides it.
 * @param env - environment to read `OMNIVOICE_PORT` from.
 * @returns the configured port, or {@link DEFAULT_PORT} when unset or invalid.
 */
export function defaultPort(env = process.env) {
  const port = Number.parseInt(env?.OMNIVOICE_PORT ?? '', 10)
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT
}

/**
 * Enforce the trailing slash VoiceStudio's MCP mount requires.
 *
 * Without it the request reaches the ASGI router as `/mcp`, which is not the
 * mounted path, so the call fails instead of redirecting.
 * @param url - a candidate endpoint.
 * @returns the endpoint with exactly one trailing slash, or `undefined` when the input is empty.
 */
export function normalizeUrl(url) {
  if (typeof url !== 'string') return undefined
  const trimmed = url.trim()
  if (trimmed === '') return undefined
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`
}

/**
 * Pick the MCP endpoint for this host.
 *
 * Precedence: an explicit `url` from the patch, then `$VOICESTUDIO_MCP_URL`,
 * then the default loopback endpoint built from `$OMNIVOICE_PORT`.
 * @param explicit - `url` supplied through the patch config, if any.
 * @param env - environment supplying the overrides.
 * @returns the normalized endpoint.
 */
export function resolveUrl(explicit, env = process.env) {
  const candidates = [explicit, env?.VOICESTUDIO_MCP_URL, `http://127.0.0.1:${defaultPort(env)}/mcp/`]
  for (const candidate of candidates) {
    const normalized = normalizeUrl(candidate)
    if (normalized !== undefined) return normalized
  }
  return `http://127.0.0.1:${DEFAULT_PORT}/mcp/`
}

/**
 * Whether an endpoint stays on this machine.
 *
 * VoiceStudio's MCP server authenticates nothing on loopback, so a non-loopback
 * endpoint means anyone who can reach that port can drive the models. This is
 * reported, not refused: VoiceStudio documents a LAN mode behind its own pin.
 * @param url - a normalized endpoint.
 * @returns true for loopback hosts and unix sockets.
 */
export function isLoopback(url) {
  try {
    const { hostname } = new URL(url)
    return (
      hostname === 'localhost' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname === '0.0.0.0' ||
      hostname.startsWith('127.')
    )
  } catch {
    return false
  }
}

/**
 * Connect DSH to VoiceStudio's MCP server.
 *
 * A stopped backend must not take the harness down, so the connection is
 * registered with `failOnStartupError: false` and a bounded reconnect: the tools
 * appear and start working once VoiceStudio comes up. The one case that needs a
 * manual nudge is a backend restart, where the client keeps a dead
 * `mcp-session-id`; toggling this bundle off and on rebuilds the session.
 * @param ctx - plugin context carrying the tool registry.
 * @param config - optional overrides from the patch (`url`, `serverName`, `headers`, timings…).
 * @returns startup work once the MCP connection and initial tool sync settle.
 */
export async function apply(ctx, config = {}) {
  const { serverName, url: explicitUrl, headers: extraHeaders, ...rest } = config ?? {}
  const url = resolveUrl(explicitUrl)

  if (!isLoopback(url)) {
    process.stderr.write(
      [
        `[dsh-voicestudio-connect] ${url} is not a loopback address.`,
        `  VoiceStudio's MCP server does not authenticate loopback clients; anyone`,
        `  who can reach that port can drive its models. Enable its local-network`,
        `  pin (Settings -> Sharing) before exposing it beyond this machine.`,
        '',
      ].join('\n'),
    )
  }

  await mcpClient.apply(ctx, {
    transport: 'streamable-http',
    serverName: serverName ?? DEFAULT_SERVER_NAME,
    url,
    headers: { [CLIENT_HEADER]: 'dsh', ...extraHeaders },
    toolCallTimeoutMs: DEFAULT_TOOL_CALL_TIMEOUT_MS,
    failOnStartupError: false,
    reconnect: { enabled: true, initialDelayMs: 1000, maxDelayMs: 30_000, maxAttempts: 10 },
    ...rest,
  })
}
