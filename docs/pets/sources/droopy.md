# Droopy (德鲁比) — 素材来源与说明

> **最终交付状态（0.11.0，2026-12-16 验收修复）**：最终 manifest 为 6 个独立片段 / 19 个动作键（新增 `sit` 主键，dh_sit 片段；hide/sleep 作为其别名）。`dh_idle` 取源帧 17–45 做成往返循环（56 帧，2.33s，循环连续）；`sleep` 等非待机动作 `loop:false`、`hold` 不超过 `seconds`。`dh_wave` 几乎只是轻微摆动，但保留为 wave（别名会注明不含真实挥手动作）。以 `web/pets/manifest.json` 和本段为准。



## 影片来源
- **Dumb-Hounded (1943)** — Internet Archive: https://archive.org/details/droopy-1943x-01-dumb-hounded
  - 使用时间戳（原片）：约 **1:42.0–1:44.8**（`dh_sit`，Droopy 站立/坐姿全身）、**2:21.8–2:24.2**（`dh_idle`，上半身）、**2:24.25–2:26.15**（`dh_wave`）
  - 原片为 480×346 低清上传版（与工作副本 `/tmp/rare/src/droopy-dumb-hounded.mp4` 对应）。
- **Out-Foxed (1949)** — Internet Archive: https://archive.org/details/07-droopy-out-foxed
  - 使用时间戳（原片）：约 **4:58.35–5:01.25**（`of_tip_hat`，全身扶帽敬礼）、**5:01.6–5:06.8**（`of_dance`，全身摆帽/举臂）、**7:16.6–7:20.1**（`of_wave`，全身转身欢呼）
  - 原片为 480×346 上传版（与工作副本 `/tmp/rare/src/out-foxed.mp4` 对应）。

> 注：时间戳为对工作副本抽帧核对后的大致位置；档案站点上的上传版本可能与工作副本存在数秒片头差异。

## 制作方法
- 严格人工选镜：先看整帧，只选 Droopy 完整全身或上半身干净、背景对比高、无遮挡、无其他角色/字幕/水印的镜头。
- 抠像：使用 macOS Vision `VNGenerateForegroundInstanceMaskRequest`（`/tmp/rare/subject_matte`，阈值 0.05）。所有入库片段逐帧抽帧检查，仅保留主体完整、无缺块/大洞/背景残留的镜头；Out-Foxed 的 `point` 种子用于避开树桩等静态道具，Dumb-Hounded 142s/144s 附近使用 `largest`（避开 140.2s 附近会误选狼的帧）。
- 归一化：640×360、24fps、透明 RGBA；按整段联合 alpha bbox 等比缩放（上限 2.5×），角色高度约 264px、底边 y≈330、水平居中 x=320，单段 ≤6s。
- 编码：WebM（libvpx-vp9，`-pix_fmt yuva420p`）+ MOV（HEVC alpha，`/tmp/hevc_alpha_encoder`，raw BGRA）。
- 别名：省略动作键使用 `manifest.json` 中 `alias: true` 的条目复用已有干净片段，仅修改 motion/loop/hold/label/weight 并注明 `alias_of`。

## 版权与用途
- Droopy / Dumb-Hounded / Out-Foxed 为 MGM（现属 Warner Bros. Discovery 等权利人）版权作品，Tex Avery 执导。
- 本目录片段仅作**本地桌宠/个人学习与展示**用途，不用于商业分发、再上传或公开素材库；如权利方要求请删除。档案站点链接仅用于说明素材出处。