# dsh-voicestudio-connect

Connect the [VoiceStudio](https://voicestudio.sh) desktop app to
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH), so the
agent can speak, clone voices, design new ones and transcribe audio.

VoiceStudio already ships an MCP server — it mounts one on its own backend the
moment the app starts. This package does not wrap it, reimplement it or add a
second process. It resolves that endpoint for your machine and registers it with
DSH's stock MCP client, so the tools show up as `mcp__voicestudio__*`.

```text
DSH  ──streamable-http──▶  http://127.0.0.1:3900/mcp/  ──▶  VoiceStudio backend
```

## Install

```bash
dsh plugin --profile web add dsh-voicestudio-connect
```

Replace `web` with your profile name (the desktop app usually uses `web` too).
Then restart DSH or let it hot-reload.

From a checkout instead of npm:

```bash
dsh plugin --profile web add "git+https://github.com/Evanescia111/dsh-voicestudio-connect.git"
```

## Prerequisites

- **VoiceStudio installed and running.** The backend has to be up before the
  tools do anything. There is nothing to download and no API key.
- VoiceStudio is free; its [docs](https://voicestudio.sh/docs/mcp) describe the
  same MCP server for Cursor, Claude Code, Codex CLI and VS Code.

## What you get

| Tool | What it does |
| --- | --- |
| `generate_speech` | Text to speech. 646 languages, `speed` (0.5–2.0), diffusion `steps`, and an `instruct` style hint (`whisper`, `excited`, …) |
| `clone_voice` | Clone a voice from a 5–30 s reference clip |
| `describe_voice` / `design_voice` | Build a voice from a written description (`gender`, `age`, `pitch`, accent, dialect) |
| `transcribe` | Speech to text |
| `list_voices` / `list_personalities` / `list_languages` | Enumerate what the backend has |
| `check_health` | Backend status, active engine, device and version |

Plus the resources `voice://{profile_id}` and `history://recent`.

## Configuration

Every key is optional. Set them in your profile's `cordis.patch.yml`:

```yaml
- id: voicestudio-mcp
  name: dsh-voicestudio-connect
  config:
    url: http://127.0.0.1:3901/mcp/   # else $VOICESTUDIO_MCP_URL, then $OMNIVOICE_PORT, then 3900
    serverName: voicestudio           # -> mcp__voicestudio__<tool>
    toolCallTimeoutMs: 600000
```

To disable the integration without uninstalling it:

```yaml
- id: voicestudio-mcp
  disabled: true
```

### Endpoint resolution

The patch dialect has no environment expansion, so the URL is computed in
`lib/index.js` — otherwise a moved backend port would need a manual patch edit.
Precedence:

1. `config.url`
2. `$VOICESTUDIO_MCP_URL`
3. `http://127.0.0.1:${OMNIVOICE_PORT}/mcp/`
4. `http://127.0.0.1:3900/mcp/`

A missing trailing slash is added back. VoiceStudio mounts the server at `/mcp/`;
a request to `/mcp` reaches its router as a different path instead of
redirecting, and the connection fails.

### Non-loopback endpoints

VoiceStudio does not authenticate loopback clients — being on `127.0.0.1` is the
credential. If you point this at any other host, the plugin prints a warning at
startup and still connects, because VoiceStudio documents a LAN mode guarded by
its own pin (`Settings → Sharing`). Anyone who can reach that port can drive its
models, so enable the pin first.

## When VoiceStudio is not running

`failOnStartupError: false` plus a bounded reconnect means a stopped backend
never takes the harness down: DSH starts, the tools are registered, and calls
succeed once VoiceStudio comes up.

The one case that needs a nudge is a **backend restart while DSH stays up**. The
MCP client keeps the old `mcp-session-id`, VoiceStudio has forgotten it, and
every call returns:

```json
{"code": -32600, "message": "Session not found"}
```

It does not heal on its own. Toggle this bundle off and on (Plugin Manager, or
`set_bundle` enabled `false` then `true`); the reconnect block then rebuilds the
session.

## Gotchas this plugin exists to save you from

These are all verified against VoiceStudio 0.5.8 on Windows. None of them are in
its MCP documentation.

### 1. The backend dies on Windows when `%LOCALAPPDATA%` is not writable

VoiceStudio redirects the Hugging Face cache to `%LOCALAPPDATA%\OmniVoice\hf_cache`
to stay under the 260-character path limit. `backend/core/config.py`'s
`_ensure_short_hf_cache_on_windows()` calls `os.makedirs(..., exist_ok=True)`
unconditionally, so an access-denied error there kills the whole process before
any route is served:

```text
PermissionError: [WinError 5] Access is denied: 'C:\Users\<you>\AppData\Local\OmniVoice'
```

Create both directories ahead of time and the `exist_ok=True` branch stays quiet:

```powershell
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\OmniVoice\hf_cache"
```

Setting `OMNIVOICE_CACHE_DIR`, `HF_HOME` or `HF_HUB_CACHE` to a writable path
skips the redirect entirely.

### 2. `generate_speech` has no `engine` parameter

The MCP schema is `text`, `language`, `profile_id`, `instruct`, `speed`, `steps`,
`format`. Which engine speaks is decided by the backend's **active engine**, a
global setting — so switching engines is an HTTP call, not a tool argument:

```bash
curl -X POST http://127.0.0.1:3900/engines/select \
  -H 'Content-Type: application/json' \
  -d '{"family":"tts","backend_id":"kittentts"}'
```

`GET /engines/tts` lists the backends and shows the live `active` value.

### 3. `check_health` is cached for 60 seconds

`GET /health` is the desktop shell's liveness probe — polled every 2 s with a
1.5 s timeout, so it answers from a cache (`_HEALTH_DEVICE_TTL_S = 60.0` in
`backend/main.py`). Right after an engine switch it can still name the previous
engine:

```text
just switched:  /health -> kittentts      /engines/tts -> active: omnivoice   <- normal
60 s later:     /health -> omnivoice      /engines/tts -> active: omnivoice   <- agree
```

Trust `/engines/tts` for a live answer. Two endpoints disagreeing for minutes is
a real problem; seconds is just the cache.

### 4. `OMNIVOICE_MCP_*` must be set on the backend process

`OMNIVOICE_MCP_OUTPUT_MODE` and `OMNIVOICE_MCP_BASE_PATH` decide whether MCP
returns audio inline or as a path. They are read by the **backend**, so setting
them on the DSH side has no effect over HTTP. The default, `resources`, inlines
the WAV as base64 — a six-second sentence is roughly 300 KB of base64 in the
model's context. Export both before launching VoiceStudio:

```powershell
$env:OMNIVOICE_MCP_OUTPUT_MODE = 'files'
$env:OMNIVOICE_MCP_BASE_PATH   = 'D:\voice-output'
```

With `files`, the tool returns `audio_url` and `output_path` instead.

### 5. The default engine is gated behind two licence acceptances

OmniVoice, the default engine, refuses to synthesize until you accept both
`k2-fsa/OmniVoice` **and** `eustlb/higgs-audio-v2-tokenizer`. Accepting one is not
enough; `/generate` keeps returning HTTP 403:

```text
Licence not accepted for k2-fsa/OmniVoice, eustlb/higgs-audio-v2-tokenizer.
```

Accept them in VoiceStudio's **Model Catalogue**, or via
`POST /models/licenses/accept` with the `fingerprint` from
`GET /models/licenses/details/<repo_id>`.

**This plugin does not accept licences for you, and neither should anything else.**
The OmniVoice weights are **CC-BY-NC** (`license_category: noncommercial`,
`commercial_inference: restricted`), with the tokenizer's upstream metadata
unreviewed (`NOASSERTION`). Read them before agreeing — personal and research use
is the intended scope, and commercial use needs your own review.

If you would rather not accept them, switch to **KittenTTS**: MIT, CPU-only,
~80 MB ONNX, English, no gate. First synthesis downloads and warms the model,
which can take tens of seconds; later ones are a few seconds.

### 6. `generate_speech` returns a 300 KB base64 blob by default

Out of the box the backend answers in `resources` mode, which puts the whole WAV
inline as base64. A 5.4-second clip measured here came back as **295 KB of JSON**.
For a coding agent that is not a nuisance, it is a context budget: two or three
sentences of narration can evict the work you were doing.

This is a backend setting, not something the plugin can rewrite per call. Set it
on the VoiceStudio process before it starts:

```text
OMNIVOICE_MCP_OUTPUT_MODE=files
```

`files` returns a local path plus a serving URL instead of the bytes, which is
what an agent should be using. The two other values are `both` (path *and*
bytes) and the default `resources` (bytes only).

Because this is host-environment configuration, the plugin deliberately does not
inject it: your backend may be a shared service, and silently changing where a
user's audio lands would be worse than the token cost. Add it to however you
launch VoiceStudio — a wrapper script, a scheduled task, or the shell that starts
the app.

The same variable also gates the container format: `format: "ogg"` / `"opus"`
require `files` or `both` mode and a working `ffmpeg`, and fail in `resources`
mode.

## Uninstalling

```bash
dsh plugin --profile web remove dsh-voicestudio-connect
```

Removing the bundle removes the MCP client row; nothing else in your profile is
touched. Your VoiceStudio install, models and licence decisions are separate and
stay where they are.

## Scope

This package connects; it does not synthesize. Speech quality, engine selection,
model downloads, licence terms and GPU support all belong to VoiceStudio. If a
tool fails, check VoiceStudio's own logs and its Settings before looking here.

## License

MIT for this package. VoiceStudio itself is **AGPL-3.0** and is a separate
program you install — this package contains none of its code. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full picture.
