# Bugs 贴纸素材来源与审片记录

> **最终交付状态（0.11.0，2026-12-16 验收修复）**：最终 manifest 为 16 个独立片段 / 24 个动作键。`bugs_ball2` 已删除（实际是 Daffy Duck 的静态图，并非兔八哥；旧表把它误列为入选片段）；`bugs_ball2` 的文件与旧预览均已移除。`bugs_idle` 取源帧 0–25 做成往返循环（50 帧，2.08s，无循环跳变）；全部非待机动作 `loop:false`，`hold` 不超过 `seconds`。下文的旧表格/计数（如 17 个片段、ball2 行）是采集时的记录，最终以 `web/pets/manifest.json` 和本段为准。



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

- 原始片段：27 个（clips/ 下 webm+mov 成对）；采集时保留原始 clip：17 个；验收修复时再删除 `bugs_ball2`（错误角色/静态图），**最终保留 16 个**；采集阶段删除 10 个问题/重复片段。
- manifest action 键：见下表（含真实动作、额外动作与别名）。

## 采集时入选片段（最终 manifest 为 24 个 action 键；下表未含收尾追加的 `peek_side`/`leap`，且 `ball2` 已删）

| action | 文件 | 秒 | motion | loop | hold | weight | label | 备注 |
|---|---|---:|---|---|---:|---:|---|---|
| idle | bugs_idle.webm / .mov | 4.5 | idle | true | 4.5 | 4 | 待机 |  |
| walk | bugs_walk.webm / .mov | 3.25 | walk | true | 3.2 | 3 | 走路 |  |
| run | bugs_walk.webm / .mov | 3.25 | run | true | 1.4 | 3 | 奔跑（别名·走路） | 别名：无合格奔跑素材（bugs_run 为白底像素风图，已剔除），复用 bugs_walk。 |
| jump | bugs_jump.webm / .mov | 1.83 | jump | false | 1.8 | 3 | 跳跃 |  |
| fall | bugs_jump.webm / .mov | 1.83 | fall | false | 1.4 | 2 | 下落（别名·跳跃） | 别名：复用 bugs_jump。 |
| land | bugs_jump.webm / .mov | 1.83 | land | false | 1.0 | 2 | 落地（别名·跳跃） | 别名：复用 bugs_jump。 |
| peek | bugs_hello.webm / .mov | 5.71 | peek | false | 2.2 | 2 | 探头 | Bugs 从地洞探出。 |
| hide | bugs_hello.webm / .mov | 5.71 | hide | false | 2.0 | 2 | 躲藏（别名·探头） | 别名：复用 bugs_hello（缩回地洞）。 |
| sleep | bugs_sleep.webm / .mov | 3.83 | sleep | false | 3.5 | 3 | 睡觉 |  |
| wave | bugs_wave.webm / .mov | 1.79 | wave | true | 1.7 | 3 | 招手 |  |
| spin | bugs_dance2.webm / .mov | 2.46 | spin | true | 2.0 | 2 | 旋转（别名·街舞） | 别名：复用 bugs_dance2（变装街舞，含旋转动作）。 |
| dance | bugs_dance.webm / .mov | 3.79 | dance | true | 3.5 | 3 | 跳舞 |  |
| chew | bugs_chew.webm / .mov | 5.04 | signature | true | 4.5 | 3 | 嚼胡萝卜 | 签名动作。 |
| shrug | bugs_shrug.webm / .mov | 1.5 | signature | false | 1.5 | 2 | 耸肩 | 签名动作。 |
| lean | bugs_hello.webm / .mov | 5.71 | signature | false | 1.8 | 2 | 倚靠（别名·探头） | 别名：无合格倚靠素材（bugs_lean 为人类角色，已剔除），复用 bugs_hello。 |
| closeup | bugs_closeup.webm / .mov | 3.0 | idle | true | 3.0 | 1 | 特写 |  |
| eat1 | bugs_eat1.webm / .mov | 1.25 | signature | false | 1.2 | 2 | 吃胡萝卜 |  |
| eat2 | bugs_eat2.webm / .mov | 1.13 | signature | false | 1.1 | 2 | 吃胡萝卜2 | Bugs 持胡萝卜与野餐篮。 |
| happy | bugs_happy2.webm / .mov | 0.33 | idle | true | 1.0 | 2 | 开心（幼年版） | 幼年 Q 版 Bugs，白色兔子，0.33s 短循环。 |
| ball | bugs_ball.webm / .mov | 1.58 | run | true | 1.6 | 2 | 运球 |  |
| soccer | bugs_soccer.webm / .mov | 1.42 | run | true | 1.4 | 2 | 踢球 |  |
| dance2 | bugs_dance2.webm / .mov | 2.46 | dance | true | 2.4 | 2 | 街舞（变装） | Bugs 穿绿上衣/紫长裤的变装版本。 |

### 保留的原始 clip 及内容说明

- `bugs_idle`（4.5s）
- `bugs_walk`（3.25s）
- `bugs_jump`（1.83s）
- `bugs_hello`（5.71s）：Bugs 从地洞探头/缩回；作为 peek 真实动作，并作 hide/lean 别名。
- `bugs_sleep`（3.83s）
- `bugs_wave`（1.79s）
- `bugs_dance2`（2.46s）：Bugs 变装（绿上衣/紫裤）街舞；作为额外动作，并作 spin 别名。
- `bugs_dance`（3.79s）
- `bugs_chew`（5.04s）
- `bugs_shrug`（1.5s）
- `bugs_closeup`（3.0s）：Bugs 面部/上身特写。
- `bugs_eat1`（1.25s）
- `bugs_eat2`（1.13s）：Bugs 持胡萝卜与野餐篮。
- `bugs_happy2`（0.33s）：幼年 Q 版白色兔子，0.33s 短循环。
- `bugs_ball`（1.58s）
- `bugs_soccer`（1.42s）

### 已剔除的原始 clip（文件已从 clips/ 删除）

| 原 clip | 剔除原因 |
|---|---|
| bugs_ball1 | TuneSquad Logo（文字/图形） |
| bugs_bunny | 其他 Q 版兔女角色（红裙），非 Bugs |
| bugs_cartoon | 其他女性兔/卡通角色，非 Bugs |
| bugs_goodvibes | “Good Vibes only / LOONEY TUNES” 文字水印 |
| bugs_heart | Bugs + Lola（金发母兔）双角色 + 爱心，多角色 |
| bugs_lean | 人类男孩角色（戴帽），非 Bugs |
| bugs_pink | 粉色母兔（Lola 风格），非 Bugs |
| bugs_popcorn | 含西班牙语字幕 “¡ESTE ES MI MEJOR SHOW!”，带文字 |
| bugs_run | 白底灰度像素风 Bugs 画，非透明/风格不符 |
| bugs_shoulder | 黑色剪影+橙色头发的其他角色，非 Bugs |

### 别名与缺失键说明

- 所有缺失的 action 键均通过复用已有 clip 的 `mov`/`webm` 路径实现，未复制文件；motion/loop/hold/label/weight 已按目标动作调整，并在 label 与 note 中标注「别名」。
- Bugs 没有合格的奔跑/下落/落地/躲藏/旋转/倚靠素材：`run` 复用 `bugs_walk`；`fall`/`land` 复用 `bugs_jump`；`hide`/`lean` 复用 `bugs_hello`；`spin` 复用 `bugs_dance2`（变装街舞，含旋转）。
- 额外动作键（非 15 个必需键）同样使用允许的 motion 值；`signature` 用于签名动作与特殊表演类动作。

## 文件位置

- manifest：`/Volumes/MacData/petgen/harvest/bugs/manifest.json`（clip 路径为相对 `web/pets/` 根，如 `bugs/<file>.mov|webm`；实际文件仍在 `/Volumes/MacData/petgen/harvest/bugs/clips/`）。
- 预览拼图：`/Volumes/MacData/petgen/harvest/bugs/preview.jpg`（按 manifest 顺序，每项一帧）。
- 源 clip：`/Volumes/MacData/petgen/harvest/bugs/clips/`（每个入选片段保留 `.webm` + `.mov`）。