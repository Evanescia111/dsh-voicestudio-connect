# Changelog

## 1.0.0

First release.

- Registers VoiceStudio's built-in Streamable HTTP MCP server with DeepSeek
  Harness, exposing `mcp__voicestudio__*` tools for speech synthesis, voice
  cloning, voice design and transcription.
- Resolves the MCP endpoint at load time from `url` config, `$VOICESTUDIO_MCP_URL`
  or `$OMNIVOICE_PORT`, and enforces the trailing slash VoiceStudio's mount
  requires.
- Warns when the endpoint is not loopback, because VoiceStudio does not
  authenticate loopback clients.
- Keeps DSH starting when VoiceStudio is down (`failOnStartupError: false` plus a
  bounded reconnect), so the tools appear once the app comes up.
- Raises the MCP tool-call timeout to 10 minutes: synthesis loads a model before
  it generates.
