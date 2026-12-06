# Third-party notices

This package contains **no third-party source code**. It is a connection layer:
`lib/index.js` resolves a URL and forwards it to DSH's own MCP client.

## Runtime dependency

| Package | License | Role |
| --- | --- | --- |
| `@deepseek-ai/dsh-mcp-client` | MIT | Ships with DeepSeek Harness. Declared as an optional peer dependency; this package never bundles it. |

`@deepseek-ai/dsh-mcp-client` is distributed as part of DeepSeek Harness and is
**not** installed from npm by this package. On the older release line the same
module was published under the `@local/dsh-mcp-client` name.

## Software this package connects to (not distributed here)

| Software | License | Relationship |
| --- | --- | --- |
| [VoiceStudio](https://voicestudio.sh) | AGPL-3.0 | Separate application, installed by the user. This package speaks to its MCP server over HTTP on loopback and contains none of its code, so no AGPL obligation attaches to this package. |
| [OmniVoice](https://huggingface.co/k2-fsa/OmniVoice) model weights | CC-BY-NC + Higgs Audio 2 + Meta Llama 3 terms | Downloaded by VoiceStudio, not by this package. Non-commercial. |
| [higgs-audio-v2-tokenizer](https://huggingface.co/eustlb/higgs-audio-v2-tokenizer) | NOASSERTION (unreviewed upstream metadata) | Downloaded by VoiceStudio, not by this package. |
| [KittenTTS](https://github.com/KittenML/KittenTTS) | MIT | Optional CPU English engine inside VoiceStudio. |
| [Piper](https://github.com/rhasspy/piper) and other VoiceStudio engines | per engine | Downloaded by VoiceStudio, not by this package. |

VoiceStudio is a trademark of its authors. This project is an independent
integration and is not affiliated with or endorsed by the VoiceStudio authors.

## Artwork

`icon.svg` and `docs/preview.svg` were drawn for this package and are covered by
its MIT license.
