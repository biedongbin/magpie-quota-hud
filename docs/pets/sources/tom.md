# Tom 贴纸素材来源与审片记录

> **最终交付状态（0.11.0，2026-12-16 验收修复）**：最终 manifest 为 9 个独立片段 / 19 个动作键。`tom_walk` 已删除（骑滑板车飞走、含全透明帧与 1px 缩小帧，不适合）；walk 改为复用 run。对 `tom_run` 取源帧 0–45（46 帧，1.92s）、`tom_hurr` 取 12–43（32 帧，1.33s）、`tom_fall` 取 12–40（29 帧，1.21s）、`tom_wave` 取 12–59（48 帧，2.0s）进行裁剪并重新编码 WebM+MOV，去掉首尾空帧、异常放大/缩小和源裁头帧；全部非待机动作 `loop:false`，`hold` 不超过 `seconds`。下文的旧表格/计数（如 10 个片段、hold 数值）是采集时的记录，最终以 `web/pets/manifest.json` 和本段为准。`tom_hurr` 是真实翻滚动作（spin 主动作；jump/leap 别名）；`tom_wave` 是挥手（wave 主动作；dance/whistle 别名）；`tom_fall` 是跌落（fall 主动作；land 别名）。



## 来源与版权

- **来源类型**：Tenor 贴纸页 与 Giphy 官方贴纸页（Looney Tunes / Tom and Jerry 贴纸）下载的透明动画 WebP/GIF，经转码为 640×360、24fps 的 MOV（HEVC alpha）与 WebM（VP9 alpha）。
- **抓取日期**：2026-12-15（UTC）。
- **逐条 URL**：无。上一轮采集未保留逐条页面 URL，仅保留原始动画文件与上述来源类型记录。
- **版权**：角色与素材版权归 Warner Bros. Entertainment 及相关权利人所有。仅用于本地桌宠（个人、本地展示）；不向外分发、不商用、不二次公开传播。如权利人要求，应立即删除。

## 审片方法

- 对每个原始 clip 抽多帧（约 20%/50%/80%，以及 6 帧密集抽查）生成 contact sheet，逐个人工审看。
- 透明通道核验：WebM 用 `ffmpeg -c:v libvpx-vp9` 解码 RGBA（默认 vp9 解码器会丢失 alpha）；MOV 用 AVFoundation 读取（alpha 0–255 正常）。非透明块/白底/圆形场景均如实记录在备注。
- 入选标准：单一目标角色、无字幕/Logo/水印/无关角色/梗图拼贴、角色完整、背景透明。角色道具（球、胡萝卜、地洞、床等）视为贴纸组成部分。
- 有问题的 clip 已从 `clips/` 删除对应 `.webm` + `.mov`，并在下方列出原因；重复片段亦已删除，manifest 中改用别名引用。

## 数量汇总

- 原始片段：22 个（clips/ 下 webm+mov 成对）；采集时保留原始 clip：10 个；删除：12 个（问题片段与重复片段）；**验收修复时又删除 `tom_walk`（空帧/缩小飞走），最终保留 9 个**。
- manifest action 键：见下表（含真实动作、额外动作与别名）。

## 采集时入选片段（最终 manifest 为 19 个 action 键；下表未含收尾追加的 `peek_side`/`leap`，`tom_walk` 已删、`walk` 改复用 run）

| action | 文件 | 秒 | motion | loop | hold | weight | label | 备注 |
|---|---|---:|---|---|---:|---:|---|---|
| idle | tom_stand.webm / .mov | 2.0 | idle | true | 4 | 4 | 待机 |  |
| run | tom_run.webm / .mov | 2.5 | run | true | 2.5 | 3 | 奔跑 |  |
| jump | tom_hurr.webm / .mov | 2.5 | jump | false | 2.2 | 2 | 跳跃（别名·翻滚） | 别名：复用 tom_hurr（Tom 空中翻滚）。 |
| fall | tom_fall.webm / .mov | 2.5 | fall | false | 2.4 | 2 | 跌落 |  |
| land | tom_fall.webm / .mov | 2.5 | land | false | 1.2 | 2 | 落地（别名·跌落） | 别名：复用 tom_fall。 |
| peek | tom_sneak.webm / .mov | 0.79 | peek | false | 0.75 | 2 | 偷看（别名·埋伏） | 别名：复用 tom_sneak（Tom 从木栅栏后探头）。 |
| hide | tom_sneak.webm / .mov | 0.79 | hide | false | 0.75 | 2 | 躲藏（别名·埋伏） | 别名：复用 tom_sneak（Tom 藏在木栅栏后）。 |
| sleep | tom_sleep.webm / .mov | 3.08 | sleep | false | 3.0 | 3 | 睡觉 | 圆床场景贴纸：圆形场景内为床/枕头/被子，圆外透明。 |
| wave | tom_wave.webm / .mov | 2.5 | wave | true | 2.4 | 3 | 招手 |  |
| spin | tom_hurr.webm / .mov | 2.5 | spin | true | 2.4 | 2 | 翻滚 |  |
| dance | tom_wave.webm / .mov | 2.5 | dance | true | 2.2 | 2 | 跳舞（别名·招手） | 别名：复用 tom_wave（Tom 举手摇摆），非真实舞蹈片段。 |
| sneak | tom_sneak.webm / .mov | 0.79 | signature | false | 0.75 | 2 | 埋伏 | 签名动作；Tom 从木栅栏后探出。 |
| brake | tom_run.webm / .mov | 2.5 | signature | false | 1.2 | 2 | 急刹（别名·奔跑） | 别名：无合格急刹素材（tom_brake 带 HAPPY 字样和 Jerry，已剔除），复用 tom_run。 |
| whistle | tom_wave.webm / .mov | 2.5 | signature | false | 1.8 | 2 | 吹口哨（别名·招手） | 别名：tom_whistle 实为与 tom_crazy 画面相同的大笑片段，已剔除；复用 tom_wave。 |
| angry | tom_angry.webm / .mov | 2.5 | signature | true | 2.4 | 2 | 生气（恶魔装） | 红魔鬼装 Tom（原 tom_idle/tom_angry2 为重复片段，已剔除）。 |
| laugh | tom_crazy.webm / .mov | 2.5 | signature | true | 2.0 | 2 | 大笑 |  |

### 保留的原始 clip 及内容说明

- `tom_stand`（2.0s）
- `tom_run`（2.5s）
- `tom_hurr`（2.5s）：Tom 空中翻滚；作为 spin 真实动作，并作 jump 别名。
- `tom_fall`（2.5s）
- `tom_sneak`（0.79s）：Tom 藏在木栅栏后探头（0.79s 短片段）。
- `tom_sleep`（3.08s）：圆床场景贴纸：圆形内为床/枕头/被子，圆外透明。
- `tom_wave`（2.5s）
- `tom_angry`（2.5s）：红魔鬼装 Tom，作为额外 angry 动作。
- `tom_crazy`（2.5s）：Tom 大笑（吐舌），作为额外 laugh 动作。

### 已剔除的原始 clip（文件已从 clips/ 删除）

| 原 clip | 剔除原因 |
|---|---|
| tom_brake | 画面含 “HAPPY” 大字 + Jerry（及太阳/球状图形），多角色+文字 |
| tom_dance | Jerry 踩黄球，非目标角色 |
| tom_idle | 红魔鬼装 Tom，与 tom_angry 画面相同（重复），不能当普通待机 |
| tom_jpjv | Tom + Jerry 多角色同框 |
| tom_jump | 鞋/梗图拼贴，非单一 Tom 动画 |
| tom_peek | Tom 躺地，画面中出现 Jerry 小鼠，多角色 |
| tom_skrp | Jerry 奔跑，非目标角色 |
| tom_slide | Jerry + “RUN!” 文字，非目标角色 |
| tom_vufi | “TOM & JERRY THE MOVIE” 电影 Logo 文字 |
| tom_whistle | 与 tom_crazy 画面完全相同的大笑/吐舌片段（重复；并非吹口哨） |
| tom_wave2 | 与 tom_wave 画面相同的重复片段 |
| tom_angry2 | 与 tom_angry 画面相同的重复片段（红魔鬼装 Tom） |

### 别名与缺失键说明

- 所有缺失的 action 键均通过复用已有 clip 的 `mov`/`webm` 路径实现，未复制文件；motion/loop/hold/label/weight 已按目标动作调整，并在 label 与 note 中标注「别名」。
- Tom 没有合格的急刹/吹口哨素材：`brake` 复用 `tom_run`，`whistle` 复用 `tom_wave`；`walk` 复用 `tom_run`（原滑板车片段已删）；`jump` 复用 `tom_hurr`（翻滚）；`peek`/`hide` 复用 `tom_sneak`；`land` 复用 `tom_fall`；`dance` 复用 `tom_wave`。
- 原始 `tom_idle` 实为红魔鬼装 Tom，不能作普通待机；普通 Tom 站立为 `tom_stand`，用作 `idle`，红魔鬼装只保留 `tom_angry` 作为额外 `angry`。
- 额外动作键（非 15 个必需键）同样使用允许的 motion 值；`signature` 用于签名动作与特殊表演类动作。

## 文件位置

- manifest：`/Volumes/MacData/petgen/harvest/tom/manifest.json`（clip 路径为相对 `web/pets/` 根，如 `tom/<file>.mov|webm`；实际文件仍在 `/Volumes/MacData/petgen/harvest/tom/clips/`）。
- 预览拼图：`/Volumes/MacData/petgen/harvest/tom/preview.jpg`（按 manifest 顺序，每项一帧）。
- 源 clip：`/Volumes/MacData/petgen/harvest/tom/clips/`（每个入选片段保留 `.webm` + `.mov`）。