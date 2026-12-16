# 大肥鱼 Dafeiyu — 素材来源与最终修订

- 上游仓库：<https://github.com/PC2005-cloud/dsh-pet>（代码 MIT，大肥鱼形象 CC BY-NC-SA 4.0：署名、非商业、相同方式共享）。
- 官方 115 段透明动作（640×360 / 24fps / 10.04s）：npm 包 `dsh-pet@0.4.14` 的 `assets/webm/`（VP9-alpha）与 release 资源 `assets-mov`（HEVC-alpha）：<https://github.com/PC2005-cloud/dsh-pet/releases/tag/assets-mov>。
- 官方 `assets/webm` 中的 20 个片段被原样选用（下面的 WebM 与官方文件哈希一致），MOV 优先使用官方 `assets-mov` 中同名文件；非官方 MOV 的 5 段在收尾时统一验证了 alpha 与帧数。片段时间戳/动作语义由官方文件名给出。

| action（主） | 本插件文件 | 官方文件名 | 时长 | 最终修订 |
|---|---|---|---|---|
| idle | `dafeiyu/idle` | 待机呼吸休闲 | 10.04s | 保持官方原片；循环待机 |
| walk | `dafeiyu/walk-in-place` | 原地漂浮踏步 | 10.04s | 播放完整片段（loop=false） |
| run | `dafeiyu/jog` | 开心小跑 | 10.04s | 播放完整片段 |
| jump | `dafeiyu/jump` | **点击回应-开心跃动**（替换原 原地跳跃抓碎头顶物品） | 10.04s | 起跳动作清晰、无顶部裁切；leap 复用 |
| fall | `dafeiyu/dragged` | 被鼠标拖拽悬空反馈 | 10.04s | 播放完整片段 |
| land | `dafeiyu/land` | 原地重力下蹲压缩 | 10.04s | 播放完整片段 |
| peek | `dafeiyu/peek` | 东张西望 | 10.04s | 播放完整片段；peek_side 复用 |
| sleep | `dafeiyu/sleep-loop` | 睡觉-循环 | 10.04s | 单次播放（loop=false） |
| wave | `dafeiyu/wave` | 点击回应-元气挥手 | 10.04s | 播放完整片段 |
| spin | `dafeiyu/spin` | 小幅度原地360度旋转展示 | 10.04s | 播放完整片段 |
| dance | `dafeiyu/cute-dance` | 可爱宅舞 | 10.04s | 播放完整片段 |
| bubbles | `dafeiyu/bubbles` | 鲸鱼吐泡泡特效 | 10.04s | 播放完整片段 |
| scared | `dafeiyu/scared` | 被吓一跳 | 10.04s | 播放完整片段 |
| maid | `dafeiyu/maid` | 优雅女仆舞 | 10.04s | 播放完整片段 |
| stretch | `dafeiyu/stretch` | 超大伸懒腰 | 10.04s | 播放完整片段 |
| yawn | `dafeiyu/yawn` | 哈欠连天 | 10.04s | 播放完整片段 |
| celebrate | `dafeiyu/celebrate` | 工作状态-雀跃庆祝 | 10.04s | 播放完整片段 |
| eat | `dafeiyu/eat-token` | 吃Token | 10.04s | 播放完整片段 |
| bow | `dafeiyu/bow` | 女仆屈膝礼仪 | 10.04s | 播放完整片段 |
| whale | `dafeiyu/whale` | 蓝鲸现世 | 10.04s | 播放完整片段 |

## 最终修订说明（2026-12-16 验收修复）

1. **动作可见性**：原 manifest 的 `hold`（1.6–4s）短于 10s 官方片段的动作出现时间，导致 jump/wave/land/celebrate/bow/stretch 等在桌宠与预览中只播到开头的待机就被切回 idle。最终版将所有非待机动作的 `hold` 设为整段长度（最多 10s，由播放端按 `seconds` 截断），保证每段动作真实出现；`hide` 保留 3s、`peek`/`peek_side` 保留 6s 的原生窗口动作时长。
2. **jump 顶部裁切**：官方《原地跳跃抓碎头顶物品》在原片中星光特效就触顶（不是我们缩放造成；已用官方 MOV 帧核对）。改用官方《点击回应-开心跃动》（241 帧，逐帧确认顶部无 alpha 触边），jump 与 leap 共用该片段。
3. **别名**：`hide` 复用 idle，`peek_side` 复用 peek，`leap` 复用 jump；manifest 均标 `alias: true`、`alias_of`、`note`。
4. 所有非待机动作 `loop:false`；待机 `idle` 使用官方原片循环。

## 许可与使用范围

大肥鱼形象为 CC BY-NC-SA 4.0（署名 PC2005-cloud/dsh-pet 及 DeepSeek 大肥鱼二创；非商业；相同方式共享）。本插件按非商业本地桌宠使用；商用/公开再分发请遵守该许可或另行取得授权。
