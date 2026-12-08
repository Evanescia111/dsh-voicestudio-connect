# dsh-voicestudio-connect

把 [VoiceStudio](https://voicestudio.sh) 桌面应用接进
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH），让 agent
能说话、克隆音色、设计音色、转写音频。

VoiceStudio 本身就带 MCP server —— 应用一启动就在自己的后端上挂好了。本插件不复刻它、
不另起进程，只是把这个端点按你的机器算出来，交给 DSH 自带的 MCP 客户端，工具于是出现在
`mcp__voicestudio__*` 下面。

```text
DSH  ──streamable-http──▶  http://127.0.0.1:3900/mcp/  ──▶  VoiceStudio 后端
```

## 安装

```bash
dsh plugin --profile web add dsh-voicestudio-connect
```

`web` 换成你的 profile 名（桌面版通常也是 `web`）。装完重启 DSH 或等它热重载。

从仓库装（不下 npm 时）：

```bash
dsh plugin --profile web add "git+https://github.com/Evanescia111/dsh-voicestudio-connect.git"
```

## 前置条件

- **VoiceStudio 已安装并在运行**。后端不在跑，工具调不出声音。不需要 API key，不需要额外下载。
- VoiceStudio 免费，它自己的[文档](https://voicestudio.sh/docs/mcp)也写了同一套
  Cursor / Claude Code / Codex CLI / VS Code 配置。

## 拿到什么

| 工具 | 作用 |
| --- | --- |
| `generate_speech` | 文本转语音。646 种语言，可调 `speed`（0.5–2.0）与扩散 `steps`，还能给 `instruct` 风格提示（`whisper`、`excited` 等） |
| `clone_voice` | 用 5–30 秒参考音频克隆音色 |
| `describe_voice` / `design_voice` | 按文字描述造音色（`gender`、`age`、`pitch`、口音、方言） |
| `transcribe` | 语音转文字 |
| `list_voices` / `list_personalities` / `list_languages` | 列出后端已有的东西 |
| `check_health` | 后端状态、当前引擎、设备、版本 |

外加资源 `voice://{profile_id}` 与 `history://recent`。

## 配置

每一项都可选，写在 profile 的 `cordis.patch.yml` 里：

```yaml
- id: voicestudio-mcp
  name: dsh-voicestudio-connect
  config:
    url: http://127.0.0.1:3901/mcp/   # 否则 $VOICESTUDIO_MCP_URL → $OMNIVOICE_PORT → 3900
    serverName: voicestudio           # → mcp__voicestudio__<tool>
    toolCallTimeoutMs: 600000
```

只想临时关掉（不卸载）：

```yaml
- id: voicestudio-mcp
  disabled: true
```

### 端点是怎么算出来的

patch 方言没有环境变量展开，所以 URL 在 `lib/index.js` 里算 —— 否则后端换了端口就得手改
patch。优先级：

1. `config.url`
2. `$VOICESTUDIO_MCP_URL`
3. `http://127.0.0.1:${OMNIVOICE_PORT}/mcp/`
4. `http://127.0.0.1:3900/mcp/`

结尾斜杠丢了会被补回来。VoiceStudio 把服务挂在 `/mcp/`，请求 `/mcp` 会以另一个路径进
它的路由而不是重定向，连接直接失败。

### 非 loopback 端点

VoiceStudio 不校验 loopback 客户端 —— 「在 127.0.0.1 上」就是凭据。指向别的机器时插件会
在启动时警告一句但仍然连，因为 VoiceStudio 自己有一套带 pin 的局域网模式
（`设置 → 共享`）。任何能摸到那个端口的人都能驱动它的模型，先开 pin 再用。

## VoiceStudio 没在跑的时候

`failOnStartupError: false` 加有界重连，意味着后端没开也不会拖垮 DSH：DSH 照常启动、
工具照常注册，VoiceStudio 起来后调用就能用。

唯一要手动推一下的情况是 **DSH 一直开着、后端中途重启**。MCP 客户端还握着旧的
`mcp-session-id`，VoiceStudio 那边已经没了，于是每次调用都返回：

```json
{"code": -32600, "message": "Session not found"}
```

它不会自愈。把本 bundle 停用再启用即可（插件管理里操作，或 `set_bundle` 先
`enabled: false` 再 `true`），重连逻辑会重建会话。

## 这个插件存在的意义：几个官方文档没写的坑

以下全部在 Windows 上用 VoiceStudio 0.5.8 实测确认，它的 MCP 文档里一条都没有。

### 1. `%LOCALAPPDATA%` 不可写时后端直接死

VoiceStudio 把 Hugging Face 缓存重定向到 `%LOCALAPPDATA%\OmniVoice\hf_cache`，为了躲开
260 字符路径上限。`backend/core/config.py` 的 `_ensure_short_hf_cache_on_windows()` 会无条件
`os.makedirs(..., exist_ok=True)`，在那里拿到拒绝访问就把整个进程带走，一个路由都没起来：

```text
PermissionError: [WinError 5] 拒绝访问: 'C:\Users\<你>\AppData\Local\OmniVoice'
```

先把两个目录建好，`exist_ok=True` 那一支就不会响：

```powershell
New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\OmniVoice\hf_cache"
```

把 `OMNIVOICE_CACHE_DIR`、`HF_HOME` 或 `HF_HUB_CACHE` 指到可写路径则完全跳过这次重定向。

### 2. `generate_speech` 没有 `engine` 参数

MCP schema 里只有 `text`、`language`、`profile_id`、`instruct`、`speed`、`steps`、`format`。
用哪个引擎是后端的**活动引擎**，一个全局设置 —— 所以换引擎是一次 HTTP 调用，不是工具参数：

```bash
curl -X POST http://127.0.0.1:3900/engines/select \
  -H 'Content-Type: application/json' \
  -d '{"family":"tts","backend_id":"kittentts"}'
```

`GET /engines/tts` 列出所有后端并给出实时的 `active`。

### 3. `check_health` 有 60 秒缓存

`GET /health` 是桌面壳的存活探针 —— 每 2 秒轮询一次、1.5 秒超时，所以它从缓存回答
（`backend/main.py` 里 `_HEALTH_DEVICE_TTL_S = 60.0`）。刚切完引擎时它可能还报上一个：

```text
刚切换完：/health → kittentts     /engines/tts → active: omnivoice   ← 正常
60 秒后 ：/health → omnivoice     /engines/tts → active: omnivoice   ← 一致
```

要看实时状态就信 `/engines/tts`。两个端点长期不一致才是真问题，几秒钟只是缓存。

### 4. `OMNIVOICE_MCP_*` 必须设在后端进程上

`OMNIVOICE_MCP_OUTPUT_MODE` 与 `OMNIVOICE_MCP_BASE_PATH` 决定 MCP 是把音频内联回来还是给
路径。读它们的是**后端**，走 HTTP 时配在 DSH 这一侧毫无作用。默认的 `resources` 会把 WAV
以 base64 内联 —— 一句 6 秒的话约 300 KB base64 进模型上下文。启动 VoiceStudio 前导出：

```powershell
$env:OMNIVOICE_MCP_OUTPUT_MODE = 'files'
$env:OMNIVOICE_MCP_BASE_PATH   = 'D:\voice-output'
```

`files` 模式下工具只返回 `audio_url` 与 `output_path`。

### 5. 默认引擎卡在两份许可后面

默认引擎 OmniVoice 必须同时接受 `k2-fsa/OmniVoice` **和**
`eustlb/higgs-audio-v2-tokenizer` 才会合成。只接受一个没用，`/generate` 照样 HTTP 403：

```text
Licence not accepted for k2-fsa/OmniVoice, eustlb/higgs-audio-v2-tokenizer.
```

在 VoiceStudio 的 **Model Catalogue** 里勾选，或 `POST /models/licenses/accept`，body 带
`GET /models/licenses/details/<repo_id>` 给出的 `fingerprint`。

**本插件不替你接受许可，别的工具也不该替。** OmniVoice 权重是 **CC-BY-NC**
（`license_category: noncommercial`、`commercial_inference: restricted`），tokenizer 上游元数据
未审（`NOASSERTION`）。同意之前先读一遍 —— 个人与研究用途是它设计的范围，商用要你自己判断。

不想接受就切 **KittenTTS**：MIT、纯 CPU、约 80 MB ONNX、英文、无门禁。首次合成要下载并预热，
可能几十秒，之后每句几秒。

### 6. `generate_speech` 默认返回 300 KB 的 base64

后端默认走 `resources` 模式，把整个 WAV 内联成 base64。本机实测一段 **5.4 秒**的语音
返回体是 **295 KB 的 JSON**。对写代码的 agent 来说这不是「有点烦」，而是直接吃上下文：
两三句旁白就能把正在做的工作挤出窗口。

这是后端设置，插件无法逐次改写。请在 VoiceStudio 进程启动前设置：

```text
OMNIVOICE_MCP_OUTPUT_MODE=files
```

`files` 返回本地路径 + 播放 URL，而不是字节本身，这才是 agent 该用的形态。另两个值是
`both`（路径和字节都要）和默认的 `resources`（只有字节）。

因为属于宿主环境配置，插件**刻意不注入**这个变量：你的后端可能还是共用的服务，偷偷改掉
用户音频的落地位置，比省这点 token 更糟。加在启动 VoiceStudio 的地方即可 —— 包装脚本、
计划任务，或启动它的那个 shell。

同一个变量还管容器格式：`format: "ogg"` / `"opus"` 需要 `files` 或 `both` 模式并装了
`ffmpeg`，在 `resources` 模式下会直接失败。

## 卸载

```bash
dsh plugin --profile web remove dsh-voicestudio-connect
```

移除 bundle 就移除了那条 MCP 客户端配置，profile 其他部分不动。你的 VoiceStudio 安装、模型
与许可决定是另一回事，原地保留。

## 边界

本包只负责**连**，不负责**合**。音质、引擎选择、模型下载、许可条款、GPU 支持全属于
VoiceStudio。工具报错时先看 VoiceStudio 自己的日志和设置，再回头看这里。

## 许可

本包 MIT。VoiceStudio 本体是 **AGPL-3.0**，是你另外安装的独立程序，本包不含它任何代码。
完整说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
