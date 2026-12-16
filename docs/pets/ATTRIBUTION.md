# 桌宠素材来源与权利说明

> 状态：0.13.0 交付（2026-12-16；manifest version 4）。0.11.1 重做了雷金纳德狐的全部动作素材；此后素材/清单未变。0.13.0 是桌宠交互、连续轮换与文档审计版本。
> 本插件的桌宠动作片段来自公开来源。**除大肥鱼的代码/素材许可外，其余角色均为受版权保护的角色素材，当前没有取得权利方授权**；仓库中的这些片段仅用于本机桌宠的个人展示/技术验证，不应公开再分发、商用或重新上传到素材站。如你是权利人或其代理并要求移除，请在本仓库开 issue。

- 除雷金纳德狐为 **1280×720** 外，其余片段统一为 640×360、24fps、透明背景 WebM（VP9 alpha）+ MOV（HEVC alpha）；角色高度约画布 73.3%（640×360 时约 264px/底边 y≈330；雷金纳德狐 1280×720 时约 528px/底边 y≈660），水平居中。
- 每个角色的逐片段来源、时间戳、审核记录见 `docs/pets/sources/<角色>.md`；`web/pets/manifest.json` 中每条动作的 `source` 字段也记录来源。完整动作库预览：`docs/pets/preview.html`；逐角色多帧拼图：`docs/pets/sheets/`；总览图：`docs/pets/overview.jpg`。以上文档与 `docs/pets/sources/` 同时包含在 npm 包内。

## 最终计数

| 角色 | 动作键 | 独立片段 | 别名键 | 必选 12 通用 + 3 签名 |
|---|---:|---:|---:|---|
| 大肥鱼 `dafeiyu` | 23 | 20 | 3 | 齐全 |
| Tom `tom` | 19 | 9 | 10 | 齐全 |
| 兔八哥 `bugs` | 24 | 16 | 8 | 齐全 |
| 德鲁比 `droopy` | 19 | 6 | 13 | 齐全 |
| 大表哥 `muscles` | 20 | 8 | 12 | 齐全 |
| 雷金纳德狐 `reginald` | 18 | 7 | 11 | 齐全 |
| 合计 | **123** | **66** | **57** | — |

> “动作键”是页面/原生可触发的动作名；其中部分键复用同一个视频片段（“别名”），配合原生窗口运动（走/跑/跳/落下/探头/藏到窗后）形成行为差异。manifest 中每条别名都有 `alias: true`、`alias_of`（指向同文件的主动作）和说明 `note`（57/57）；其中 43 个的 UI 标签也含“别名”，其余 14 个（多为 `peek_side`/`leap` 及个别短动作）由 manifest 元数据标明。每个角色实际拥有的独立逐帧动画片段数见上表——并非每个角色都有 10+ 个独立片段，请以此表为准。

## 1. 大肥鱼（`dafeiyu`）

- 来源：<https://github.com/PC2005-cloud/dsh-pet>（上游素材仓库，代码 MIT；另见 <https://github.com/Bai-Cute/big-blue-fish-desktop-pet>）。上游有 115 段透明动作（640×360 / 24fps / 10.04s），官方 HEVC-alpha MOV 在 release `assets-mov`：<https://github.com/PC2005-cloud/dsh-pet/releases/tag/assets-mov>。
- 本插件选用 20 个官方片段（有效动作键 23 个：12 通用 + 3 签名 + 2 变体 + 6 额外）。20 个 WebM 均为官方原始文件的哈希一致副本（来源映射见 `docs/pets/sources/dafeiyu.md`）。
- 修订：`jump`/`leap` 改用官方《点击回应-开心跃动》（原《原地跳跃抓碎头顶物品》的星光触顶被裁切，已弃用）；`idle` 保持官方无缝待机；所有非待机动作以官方完整片段（10.04s）播放，`hold` 设为接近整段长度，避免动作落在 hold 之后而看不到。
- 形象与许可：大肥鱼的 Q 版形象为 DeepSeek/大肥鱼二创，上游 README 标注为 **CC BY-NC-SA 4.0**（署名、非商业性使用、相同方式共享）。本仓库按非商业、署名方式使用；如需商用请自行取得授权。

## 2. Tom、兔八哥（`tom`、`bugs`）

- 来源：Tenor 贴纸页与 Giphy 贴纸页（Tom and Jerry / Looney Tunes 相关的透明动画 WebP/GIF）下载后转码；抓取日期 2026-12-15。没有保留逐条页面 URL；审片与剔除记录见 `docs/pets/sources/tom.md`、`docs/pets/sources/bugs.md`。
- 最终修订：
  - Tom：`tom_walk`（骑滑板车飞走、空帧/缩到 1px，已剔除）不再收录；walk 等键复用 run。对 run / hurr（翻滚）/ fall / wave 截取完整稳定的帧段，去掉首尾全透明、缩成小点、异常放大和源裁头帧；详见来源文档。
  - 兔八哥：错误的 `bugs_ball2`（实为 Daffy Duck 静态图）已删除；Bugs 为 16 个独立片段 / 24 个动作键。`bugs_idle` 用有效区间做了往返（palindrome）处理，循环无缝；非待机动作全部单次播放（`loop:false`）。
- 权利：Tom、兔八哥及其相关作品版权归 Warner Bros. Entertainment 等权利人所有。仅用于用户本地桌宠。

## 3. 德鲁比（`droopy`）

- 来源：Internet Archive 的《Dumb-Hounded》(1943)：<https://archive.org/details/droopy-1943x-01-dumb-hounded>，以及《Out-Foxed》(1949)：<https://archive.org/details/07-droopy-out-foxed>。
- 制作：按时间段抽帧，macOS Vision `VNGenerateForegroundInstanceMaskRequest` 主体掩码（人工逐段挑镜头、`largest`/`point` 选择实例），联合 bbox 归一化，WebM+MOV 转码；逐帧抽查确认角色完整（见 `docs/pets/sources/droopy.md`）。6 个独立片段 / 19 个动作键。
- 最终修订：`dh_idle` 取原片中首尾姿态接近的区间做成往返循环（2.33s，无缝）；`sleep` 等非待机动作改为单次播放；无额外真实片段时用别名 + 原生窗口运动。
- 权利：Droopy / Tex Avery 短片版权归 MGM / Warner Bros. Discovery 等权利人所有（具体状态请自行核实）；仅本地使用。

## 4. 大表哥 Muscles Mouse（`muscles`）

- 来源：Internet Archive 的《Jerry's Cousin》(1951)：<https://archive.org/details/jerrys-cousin-1951-restored>。
- 制作：按时间段抽帧，`rembg` 的 `isnet-anime` 模型 + 面积连通域/填洞/软边，联合 bbox 归一化；逐帧抽检保留完整独立片段（见 `docs/pets/sources/muscles.md`）。8 个独立片段 / 20 个动作键。
- 最终修订：新增独立 `muscles/idle.webm|mov`（取 putcap 片段的戴帽站定区间做往返循环，1.42s）；`putcap` 保留为“戴帽整理”动作；非待机动作单次播放；`sleep` 使用 putcap 别名。
- 权利：角色与影片版权归 MGM / Warner Bros. Discovery 等权利人所有；仅本地使用。

## 5. 雷金纳德狐 Reginald Fox（`reginald`）

- 0.11.1 重做。来源：《Out-Foxed》(1949) 的 1080p 修复版，Internet Archive 条目 <https://archive.org/details/25-tex-avery-1-min-hd-clips-compilation> 中的 `07 Out-Foxed (1949).m4v`（1482×1080，~23.98fps，约 8:18）；参考图 `docs/pets/fox-final.png` / `reginald.jpg` 取自同一影片。
- 制作：逐帧运行 macOS Vision `VNGenerateForegroundInstanceMaskRequest`，按橙色像素选择 Reginald Fox 实例（把 Droopy 排除）；门边近景用相邻/颜色清理保留茶杯/茶碟和单片眼镜并去除蓝绿残片；桌上镜头按颜色去除椅子和桌子，并对 Vision 把桌子合并进同一实例的 1 帧用相邻干净帧掩码修复；去除残留绿色背景；以联合 alpha 包围盒归一化，输出 1280×720 / 24fps 的透明 WebM（VP9-alpha）+ MOV（HEVC-alpha）。没有使用旧版 640×360 低清片段。
- 7 个独立片段 / 18 个动作键 / 11 个别名：
  - `idle`（端茶待机，68 帧 / 2.83s，往返循环，已删重复端帧）
  - `tea`（喝茶，36 帧 / 1.50s，绿野端杯）
  - `walk`（端杯示意，48 帧 / 2.00s，站立端杯抬手；不是真实步态，label/note 如实说明，由原生窗口按 walk 轨迹水平平移）
  - `wave`（举杯致意，54 帧 / 2.25s，门边举杯/挥手）
  - `run`（端茶疾跑，41 帧 / 1.71s；源 41–53 帧的 Vision 合并 Droopy/布袋问题无法通过掩盖修补消除，最终裁掉，只保留无瑕疵连续前缀）
  - `sit`（坐姿品茶，54 帧 / 2.25s；去除桌椅；源帧 40 的合并桌子掩码已修复并通过复审）
  - `monocle`（扶单片眼镜（近景），26 帧 / 1.08s，源 146.30–147.38s 蓝门近景；保留杯子/茶碟、单片眼镜、手部动作；近景源画面底边裁切、半身构图，尾巴完整在画内；避免 146.12–146.21s 转场残影）
- `peek`/`peek_side`/`bow` 仍复用 `monocle`，`land`/`hide`/`sleep` 复用 `sit`，`jump`/`fall`/`leap` 复用 `run`，`spin`/`dance` 复用 `idle`。
- 权利：角色与影片版权归 MGM / Warner Bros. Discovery 等权利人所有；仅用于本地桌宠，不公开再分发/商用。

## 使用范围

本仓库/插件为个人本地使用的 Quota HUD 插件。除大肥鱼的 CC BY-NC-SA 4.0 素材按该许可使用外，其余角色素材不应随任何商业或公开发行物分发；如需公开发布或商业化，请替换为已获授权或原创的素材。大肥鱼素材再分发也须遵守 CC BY-NC-SA 4.0（署名、非商业、相同方式共享）。
