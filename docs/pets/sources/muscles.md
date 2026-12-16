# 大表哥 Muscles Mouse 资源来源

> **最终交付状态（0.11.0，2026-12-16 验收修复）**：最终 manifest 为 8 个独立片段 / 20 个动作键。新增 `muscles/idle.webm|mov`：取 putcap 源帧 42–59（戴帽站定）做成往返循环（34 帧，1.42s，无缝）；`idle` 改用它；`putcap` 保留为“戴帽整理”动作键（sleep 别名指向 putcap）。全部非待机动作 `loop:false`，`hold` 不超过 `seconds`。旧表/计数（7 个片段等）与最终版差异以 `web/pets/manifest.json` 和本段为准。



- 角色：大表哥（Muscles Mouse），Jerry 的壮表哥；棕毛、绿帽、黄衣黑条/黑带。
- 来源影片：*Jerry's Cousin* (1951, MGM / Tom & Jerry)，动画导演 William Hanna / Joseph Barbera。
- 来源链接：https://archive.org/details/jerrys-cousin-1951-restored
- 本地素材：`/tmp/rare/src/jerrys-cousin-62.mp4`（720×480 非方形像素，23.976fps，6:44.89；解码时按 SAR 修正为 788×480 再归一化）。
- 抽取方式：ffmpeg 按 24fps 抽帧 → rembg `isnet-anime` 生成 alpha → 保留面积 ≥120px 的连通域 + 二值填洞 + 2px 软边扩展（剔除背景半透明残留）→ 单帧弱 alpha 增强（hatwalk 第 25 帧）→ 联合 bbox 等比缩放（≤2.5×）到角色高 264px、底边 y=330、中心 x=320，640×360@24fps 透明 → WebM(VP9 alpha, crf30, auto-alt-ref 0) + MOV(HEVC alpha，`/tmp/hevc_alpha_encoder`) 。
- 所有片段均单人独占画面（无 Tom/Jerry/其他角色入镜，无字幕/水印），并逐帧抽帧拼图肉眼确认角色完整、无大洞/缺块/绿边/背景残留。

## 保留片段（7 个独立文件）

| clip 名 | 动作键（主） | 源时间戳 | 时长 | 分辨率/fps | 角色状态 |
|---|---|---|---|---|---|
| putcap | idle | 06:10.25–06:12.75 | 2.5s | 640×360 / 24fps | 捡帽→戴帽→调整→站定；单人，纯色墙/地板 |
| walk | walk | 06:14.92–06:18.92 | 4.0s | 640×360 / 24fps | 戴帽走向鼠洞；单人，高对比墙面/地板 |
| run | run | 04:04.76–04:06.22 | 1.46s | 640×360 / 24fps | 贴地飞奔；单人，简单渐变背景 |
| flex | flex | 06:08.92–06:10.42 | 1.5s | 640×360 / 24fps | 无帽张臂摇摆/秀姿态；单人 |
| peek | peek | 05:13.17–05:14.75 | 1.58s | 640×360 / 24fps | 从帽底探头钻出并蹲伏；单人纯色渐变 |
| hatwalk | appear（额外）/ jump 等别名 | 05:14.83–05:17.33 | 2.5s | 640×360 / 24fps | 起身、整理绿帽、小跑；单人纯色渐变 |
| spit | throw（签名） | 02:34.00–02:35.33 | 1.33s | 640×360 / 24fps | 站定→转头→吐出暗器；单人纯色渐变 |

## 别名映射（manifest 内 label/note 已标“别名”）

- jump → hatwalk；fall → run；land → peek；hide → peek；sleep → putcap；wave/spin/dance/crack → flex；throw = spit（真实吐射动作）；idle = putcap。
- 额外键：spit（同 throw 片段）、appear（同 hatwalk 片段）。

## 未采用素材及原因

- 04:04 前奔跑段（244.67s 附近）：开头含鸽子群镜头，且角色在第一帧不完整；已裁掉。
- 04:09–04:10 举炸弹/扔炸弹段（236.17–239.42s）：rembg 未包含黑色炸弹本体，翻倒瞬间 42/43/48/53 帧角色 alpha 破碎，末段还把门把手误粘在帽顶 → 整段弃用（无炸弹本体且帧不完整，宁缺毋滥）。
- 04:07 及 06:02 左右：Tom 与 Muscles 同框/被道具遮挡，非单人干净镜头 → 弃用。
- 02:56–03:08 餐桌与 Tom 同框、03:36 后与 Jerry 同框：其他角色入镜 → 弃用。
- 01:32–01:58、05:50–05:58、06:20 后：Muscles 过小（<60px 高）或仅露局部、背景复杂、rembg alpha 大面积丢失（如 06:14.25s 起步帧边缘裁切+低置信度）→ 弃用。
- 04:17 左右水管逼近段：道具遮挡，rembg 将水管误识别为半透明背景残留 → 弃用。

## 版权说明

- 上述片段来自 1951 年 MGM 动画《Jerry's Cousin》，版权归 MGM / Warner Bros. / Turner 等权利人所有。
- 仅用于本地桌面宠物（web/pets）个人展示与本地运行；不得公开分发、商用或再发布原始片段。
- 归档链接仅作为来源标注：https://archive.org/details/jerrys-cousin-1951-restored 。