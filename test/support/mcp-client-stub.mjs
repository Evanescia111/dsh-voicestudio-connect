/**
 * Stand-in for `@deepseek-ai/dsh-mcp-client`, which only resolves inside a running
 * harness. `loaded-plugin.mjs` rewrites the import specifier to point here so the
 * module under test can be exercised by plain `node --test`.
 *
 * It mirrors the real module's contract: it exports `inject` and an `apply` that
 * receives the fully resolved config.
 */

let last = null

/** Services the real client declares; `lib/index.js` re-exports this. */
export const inject = ['tools']

/**
 * Record the config the plugin forwards.
 * @param _ctx - plugin context; unused here.
 * @param config - the resolved MCP client configuration.
 */
export async function apply(_ctx, config) {
  last = config
}

/**
 * The config most recently handed to {@link apply}.
 * @returns the recorded config, or null before any call.
 */
export function recordedConfig() {
  return last
}
