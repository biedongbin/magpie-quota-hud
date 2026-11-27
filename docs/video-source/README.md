# Magpie Quota HUD 0.5.0 — README demo sources

Two actual MP4s, English and Simplified Chinese burned-in captions, rendered locally from real 0.5.0 web UI screenshots and actual status-line wrapper output. Both are 30.000 seconds, 1280 × 720, 30 fps, muted. The product UI remains Chinese in both edits. These are screenshot compositions with brief reveals and a reading indicator, not continuous screen recordings or native-window recordings.

Outputs: [English video](../videos/magpie-quota-hud-en.mp4), [English cover](../videos/magpie-quota-hud-en.jpg), [Chinese video](../videos/magpie-quota-hud-zh-CN.mp4), [Chinese cover](../videos/magpie-quota-hud-zh-CN.jpg).

## Brief and scope

Production mode: `produce`; baseline: current `package.json` version 0.5.0 and actual local UI/service modules. Intended audience: developers encountering the project in its README. The task authorized offline composition, safe fixtures, screenshots, and local deliverables only. No account data, credentials, remote media, speech, music, installation, Git operations, uploads, or publishing were used.

The first production pass budget was 20 minutes, two preview passes, one complete bilingual encode, and one complete verification pass; pause on missing local dependencies or three repetitions without a new diagnosis. The Homebrew encoder was present but could not launch because a local x265 dynamic library was missing. An already installed working FFmpeg 7.1.1 was used instead; no system files were changed. A pre-existing Android Studio JavaCPP FFmpeg 7.1.1 archive supplied the temporary ffprobe executable and its libraries. The production pass stayed offline and did not install software.

## Storyboard

Editable text, frames, source crop boxes and claim evidence live in [storyboard.json](./storyboard.json). All times are seconds, all percentages are fictional fixture readings.

| Time | View | English caption | Chinese caption |
| --- | --- | --- | --- |
| 0.0–6.5 | Card | See how much of each account’s allowance you’ve used this cycle. | 每个账号并排显示各周期的已用比例。图中 Codex 同时显示 5 小时和周额度。 |
| 6.5–9.5 | Glass | Glass brings the most-used cycle to the front for each account. | 玻璃样式放大每个账号中使用率最高的周期。 |
| 9.5–12.5 | Compact | Compact puts each account and its cycles on a single row. | 紧凑样式将同一账号的各个周期并排收进一行。 |
| 12.5–15.5 | List | List gives each cycle its own row and usage bar. | 列表样式每行显示一个周期，可逐行对照用量进度。 |
| 15.5–19.0 | Floating settings | Pick the accounts shown on the HUD and set its reading interval. | 选择悬浮窗显示的账号，并设置读取额度的间隔。 |
| 19.0–22.5 | Status-line settings | Choose and reorder status-line accounts separately for Claude Code. | Claude Code 状态栏可以单独勾选账号，并用箭头调整顺序。 |
| 22.5–30.0 | Actual wrapper stdout | Append quota to your current line, replace it, or restore the original. | 可在原状态栏末尾追加额度，也可覆盖显示，或恢复原配置。 |

The four main chapters are overview, layouts, settings, and status line. The 12-frame horizontal reveals expose the incoming composition without crossfading text. The bottom chapter tracks show progress. The terminal indicator guides the viewer through append, replace and restore. There is no audio track and no separate subtitle track.

## Product evidence and boundaries

| Claim | Current source evidence | Status |
| --- | --- | --- |
| Version 0.5.0 | [package.json](../../package.json) | Read |
| All allowance windows show percent used | [web/app.js](../../web/app.js), `readings`, `cardMetrics` | Read and shown |
| Glass prioritizes greatest usage | [web/app.js](../../web/app.js), `glassMetrics` | Read and shown |
| Compact and list have different row organization | [web/app.js](../../web/app.js), `compactMetrics`, `listMetrics` | Read and shown |
| Account selection/order and reading interval | [web/index.html](../../web/index.html), `#settings-controls` | Read and shown |
| Append, replace, restore | [web/index.html](../../web/index.html), `#export`, `#export-replace`, `#export-off`; [server/hud-statusline.mjs](../../server/hud-statusline.mjs), `previous`, `accountText` | Read; commands executed against isolated configuration |

This does not establish real account connectivity, real balances, billing accuracy, native-window drag/click behavior, or long-running refresh behavior. The content screenshots use the actual web implementation shown by the native host, but were captured in a headless browser. The terminal image is a presentation of actual stdout, not a screenshot of the complete Claude Code application. The source capture has verified original-settings restoration against an isolated fixture configuration, not against a user's personal configuration.

## Capture inputs and safety

[Capture implementation](./capture.mjs) and [machine capture evidence](./assets/capture-evidence.json) preserve the initial acquisition chain. It starts a fixture gateway and the actual local service on ephemeral loopback ports; creates a temporary HOME, XDG configuration/cache and Claude config; and aborts non-loopback browser requests. It reads no real account configuration. Account emails end in `.invalid`. The fixture includes Codex, ZCode and Ollama Cloud, with a selection of 5-hour, weekly and monthly windows. The percentages are example values, not live quota.

| Frozen input | Pixels | Used in composition |
| --- | --- | --- |
| [card.png](./assets/card.png) | 1020 × 1092 | Full panel, aspect preserved |
| [glass.png](./assets/glass.png) | 1020 × 1101 | Full panel, aspect preserved |
| [compact.png](./assets/compact.png) | 900 × 306 | Full panel, aspect preserved |
| [list.png](./assets/list.png) | 1020 × 432 | Full panel, aspect preserved |
| [settings.png](./assets/settings.png) | 2520 × 1323 | Separate source-coordinate crops for floating and Claude Code columns; full controls retained |
| [statusline.png](./assets/statusline.png) | 2200 × 960 | Crop `(24,154)–(1860,660)` retains all three complete output pairs, excludes redundant presentation heading and footer |

The compact UI's `Ollama Clo…` is the product's own truncation, retained in the screenshot. No UI values or wording were painted over. The background, titles, subtitles and progress tracks belong to the composition. Input and output SHA-256 values and exact source dimensions are calculated in [verification.json](./verification.json), not inferred from filenames.

## Reproduce with existing local tools

Working directory for every command below: the repository root. Dependencies are already-installed Python 3 with Pillow and numpy, working FFmpeg with `libx264`, ffprobe, and the local macOS system fonts recorded in the verification report. Python creates no bytecode cache when run as the main script. No network access or installation is required by the renderer.

First generate inexpensive preview sheets:

```sh
python3 docs/video-source/render.py preview --preview-dir /tmp/magpie-hud-preview
```

Open both sheets and verify them before encoding. Render both language versions, then extract final covers, encoded contact sheets and verification evidence:

```sh
FFMPEG='/path/to/existing/ffmpeg' python3 docs/video-source/render.py render
FFMPEG='/path/to/existing/ffmpeg' FFPROBE='/path/to/existing/ffprobe' \
  python3 docs/video-source/render.py verify
```

`FFMPEG` and `FFPROBE` default to the corresponding commands on PATH; use overrides only when necessary. For this run, the working encoder was the pre-existing executable at `/Applications/BlueStacks.app/Contents/MacOS/ffmpeg`. The probe came from the pre-existing archive `/Applications/Android Studio.app/Contents/plugins/android/lib/ffmpeg-7.1.1-1.5.12-macosx-arm64.jar`; its `org/bytedeco/ffmpeg/macosx-arm64/ffprobe` and `.dylib` entries were extracted to an OS temporary directory, made executable, then passed through `FFPROBE`. This is reuse of existing binaries, not installation. These machine-specific paths are documentation of this run, not script defaults.

The renderer refuses to overwrite either existing video by default. For an intentional rerender, `render --replace` encodes both outputs into a temporary directory under the video directory and replaces the two final names only after successful encoding. The verifier overwrites the two derived JPEG covers, the two encoded contact sheets, and its report. It checks metadata, decodes all frames, extracts covers at frame 90 (3.000 seconds) from the actual encoded videos, and calculates hashes. Output JPEGs are derived from decoded frames, not from unencoded compositions. `verify` can run independently after a successful render.

To recapture screenshots, use the existing capture environment:

```sh
PLAYWRIGHT_MODULE='/path/to/existing/playwright' \
CHROME_EXECUTABLE='/path/to/existing/chrome' \
  node docs/video-source/capture.mjs
```

The capture script first resolves an already-installed `playwright`, with an existing `/tmp/pwcheck/node_modules/playwright` fallback; Chrome defaults to the existing macOS application. It never downloads either dependency. It overwrites the six frozen PNG inputs and capture evidence, so rerun preview, render and verify afterward. The isolated fixture directories are retained in OS temporary storage for audit. Capture dates and reading labels are time-dependent; screenshots acquired later can differ. Re-encoding frozen screenshots preserves the composition, but different fonts, Pillow, FFmpeg or libx264 versions can change pixels/bytes. Byte-identical output across machines is not claimed. Font files and installed media binaries are not copied into the repository.

## Verification and local README use

[English encoded contact sheet](./contact-en.jpg), [Chinese encoded contact sheet](./contact-zh-CN.jpg), and [machine report](./verification.json) are generated from final media. Both MP4s use H.264 / yuv420p / BT.709 with faststart, square pixels and a 16:9 display aspect. The report distinguishes the declared 900 frames from ffprobe's decoded frame count, and records a separate strict full-decode command. `moov` precedes `mdat` in each MP4. Covers are frame 90, not independently designed stills.

Local README reference examples (for a README at the repository root):

```md
[![Magpie Quota HUD English demo](docs/videos/magpie-quota-hud-en.jpg)](docs/videos/magpie-quota-hud-en.mp4)
[![Magpie 额度悬浮窗中文演示](docs/videos/magpie-quota-hud-zh-CN.jpg)](docs/videos/magpie-quota-hud-zh-CN.mp4)
```

Visual review status and exact final sizes/hashes are documented in [REVIEW.md](./REVIEW.md). No external hosting or remote playback was attempted. Local graphical movie-player playback was not used; final encoded frames spanning every state, every chapter reveal, all terminal modes, first frame and last frame were inspected in contact sheets, alongside strict full-stream decoding. This is the practical visual verification scope; the sheets and complete local videos remain available for further playback review.
