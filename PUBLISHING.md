# Publishing checklist

Everything in this file has been done in the working tree. The steps left are the
ones that need your GitHub account and npm credentials.

## 1. Set your GitHub owner

The repository URL, homepage, issue tracker, the two install snippets and the
market submission all read `OWNER`. Replace it once:

```bash
node scripts/set-owner.mjs <your-github-login>
```

The script validates the login against GitHub's rules and fails if any
placeholder would survive.

## 2. Configure git

`user.name` and `user.email` are empty on this machine, so the first commit would
fail or be attributed to nobody:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

## 3. Create the repository and push

`gh` is not installed. Either install it (`winget install GitHub.cli` then
`gh auth login`), or create an empty repository in the browser and push:

```bash
cd dsh-voicestudio-connect
git init -b main
git add -A
git commit -m "feat: register the VoiceStudio MCP server with DSH"
git remote add origin https://github.com/<owner>/dsh-voicestudio-connect.git
git push -u origin main
```

Then add the topic the index requires:

```bash
gh repo edit --add-topic dsh-plugin
```

(or **Settings → Topics** in the browser: add `dsh-plugin`).

## 4. Local checks before pushing

```bash
npm test                       # 10 contract tests, no dependencies
node --check lib/index.js      # syntax
```

`npm pack --dry-run` should list 15 files: the five documents, the patch, both
locale files, `docs/`, `icon.svg`, `lib/index.js` and `package.json`. If `test/`,
`scripts/` or `market/` appear, they are being shipped by accident — they are
deliberately outside `files`.

`node --test test/` does not work on this machine: the runner spawns a child
process and the sandbox denies it (`spawn EPERM`). `npm test` invokes the file
directly instead, which is why the script is written that way.

## 5. Publish to npm (recommended)

The index prefers registry installs: they are prebuilt, so users never have to
grant a build script permission.

```bash
npm login
npm publish
```

The name `dsh-voicestudio-connect` was unclaimed on 2026-12-06 — confirm before relying on
it:

```bash
npm view dsh-voicestudio-connect version   # 404 means still available
```

Two known npm delays, neither a bug in this package:

- A brand-new name can report success while only a `0.0.0-stage` placeholder is
  installable, or while its tarball 404s for a few minutes.
- `registry.npmmirror.com` sometimes keeps serving that placeholder as `latest`
  long after the real version lands. If a Chinese user installs an empty package,
  this is why.

## 6. Cut a release (only if you skip npm)

If the package is on npm, skip this — and leave `tarball` out of the market file.
Otherwise attach the packed tarball to a GitHub Release, and give it a
version-free filename, because the index resolves `releases/latest/download/<name>`
literally:

```bash
npm pack
# rename dsh-voicestudio-connect-1.0.0.tgz -> dsh-voicestudio-connect.tgz
# upload it to a Release tagged v1.0.0
```

Then uncomment the `tarball` line in `market/dsh-voicestudio-connect.yml`.

## 7. Submit to the community index

Fork `awesome-dsh-plugin/awesome-dsh-plugin`, copy
[market/dsh-voicestudio-connect.yml](market/dsh-voicestudio-connect.yml) to
`data/plugins/<owner>__dsh-voicestudio-connect.yml`, and open a pull request.

The index's automated checks require:

| Requirement | State here |
| --- | --- |
| `package.json` declares `dsh.bundle` | yes |
| Repository has the `dsh-plugin` topic | step 3 |
| Repository is at least one day old | step 3, then wait |
| `url` matches `https://github.com/<owner>/<repo>` | step 1 |
| `category` is one of the 23 accepted values | `voice` |
| `description.en` is one line ending in a period | yes |
| `icon` is a GitHub-hosted **bitmap** (SVG is rejected) | `docs/icon.png` |
| `tarball`, if present, is on GitHub and version-free | step 6 |

Screenshots are optional: add a `screenshots.json` at the repository root listing
1–8 paths relative to the plugin directory, or absolute GitHub URLs. There are none
yet — a screenshot of the Plugin Manager entry and of a real synthesis would be
worth adding, but it should be a capture of the running app, not a mock-up.

## What is verified, and what is not

Verified on this machine (VoiceStudio 0.5.8, Windows, RTX 4060):

- The bundle activates and `mcp__voicestudio__*` tools appear.
- `check_health` returns `{"status":"ok","device":"cuda (...)","engine":"omnivoice"}`.
- `generate_speech` returned a 5.38 s WAV; the decoded RIFF header is mono, 24 kHz,
  16-bit (258466 bytes). This backend was in the default `resources` output mode, so
  the payload arrived inline as base64 — see gotcha 6 in the README. The audio
  content itself was not listened to.
- The endpoint resolution, the trailing-slash rule and the applied config are
  covered by 10 tests.
- `package.json` parses; the packed file list is the intended 15 files.

Not verified:

- A cold install from npm or from `git+https://`, on a machine that has never run
  this bundle. The current install is a directory link, and `files` is not applied
  to links, so a link install proves nothing about the published tarball.
- Any platform other than Windows.
- The Plugin Manager's detail page rendering. `docs/DETAIL.md` is one image line
  and `preview.svg` uses no fonts, scripts or animation, but whether the image
  renders correctly in the sidebar was not observed.
