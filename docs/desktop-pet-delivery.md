# 桌宠 0.13.0 交付说明（交互、连续轮换与审计）

> 2026-12-16。0.11.1 的狐狸 HD 重做已通过独立复核；0.12.0 补齐桌宠的点击、拖动、右键菜单与额度刷新反应；0.12.1 修正点击反应截断、把桌宠设置拆成设置页独立卡片；0.12.2 改为连续动作轮换并排除复用 idle 的别名。**0.13.0 是代码与文档审计后的最终交付版本**：未改素材/manifest/运行逻辑（仍为 manifest version 4、123 键 / 66 独立片段 / 57 别名），校对文档、预览、设置截图与包内容。0.11.0/0.11.1 的验收与狐狸记录保留在下文。


## 0. 0.12.x 新增：桌宠互动与事件反应

- **所有动作连续轮换（0.12.2）**：当前角色按 activity / reduced-motion 过滤后的可用动作键（含移动、探头/隐藏、睡眠、签名和别名动作）组成一个**洗牌包**；一轮内每个动作只出现一次，全部播完才重新洗牌。**只复用 `idle` 片段的别名（如 Reginald 的 `spin`/`dance`、Dafeiyu 的 `hide`、Droopy 的 `peek`/`peek_side`）不进入轮换**，因为它们在轮换中途看起来像“回到第一个动作”；它们仍是 manifest 中可触发的动作键，但自动/点击轮换和“随机表演”只选择有自己视觉片段的动作。自动调度和单击角色共用这个队列：单击立即取下一个动作，移动/跳/探头等也会轮到。**每个动作完整播放后直接开始队列中的下一个动作，中途不回到 `idle`**；只有整轮播完（或启动、刷新/拖动打断后）才回 `idle` 短暂休息（正常 1.6–4s、活泼 0.9–2.4s、安静 8–16s），再开始下一轮。正常轮换键数：Dafeiyu 21、Tom 18、Bugs 23、Droopy 16、Muscles 19、Reginald 15。安静模式只留 `sleep`，减少动态只留静止动作。单击时只有指针位于角色中央命中带才会接收鼠标事件。
- **设置页独立卡片**：桌宠设置（显示、角色、大小、活跃度、允许离开）从“悬浮窗”卡片移出，成为设置页右栏的独立“桌宠”卡片；控件 id、设置 API 和持久化方式不变。
- **拖动 → 拎起并落回**：在角色上按住并移动超过 6px 后进入原生窗口拖动，窗口由 WindowServer 跟随鼠标；助手等待真实鼠标键松开（50ms 轮询 `NSEvent.pressedMouseButtons`），随后页面播放 `land` 反应并请求 helper 用落地轨迹把桌宠送回悬浮窗上方（带小幅回弹）。拖动期间页面暂停计时，helper 忽略手也忽略 HUD 移动引起的复位，不会在拖到一半时把桌宠拽回去。若页面未响应，页面有 12s 兜底回到 idle。
- **右键角色 → 原生菜单**：`切换角色`（按 manifest 顺序循环）、`安静模式 / 恢复正常`、`随机表演`、`隐藏桌宠`；菜单文字按 `lang` 本地化（en / zh-TW / ja / de，其余中文）。选择后由桌宠页面用自带的 control token 调用 `POST /api/settings` 持久化，helper 最多 1s 后通过 `pet.json` 轮询采纳；安静模式恢复时回到进入安静前的活跃度（默认 normal）。
- **鼠标命中与点击穿透**：`PetPanel` 禁止成为 key/main window，不偷键盘焦点；helper 以 30Hz 根据鼠标位置和角色命中椭圆（中心在画布宽 50%、高 45%（底起），半径宽 34%、高 36%）切换 `ignoresMouseEvents`。角色画布透明边缘、以及脚部下方与 HUD 重叠的 8.3% 带不接鼠标事件，仍可点到悬浮窗/其他应用。拖动、隐藏在后层（peek/hide）时不启用命中。
- **额度刷新 → 好奇探头**：HUD 页对 `data.accounts` 计算去除 `readAt`/`todayTokens`/`freshness` 等波动字段的签名；首次加载不发事件；手动刷新或配额读数变化时，通过 HUD 的 native frame 桥发送 `{op:'petEvent', event:'refresh'}`。helper 转发给桌宠页 `qpet.event('refresh')`：仅在 `idle`、非安静、非 reduce-motion 时播放 `peek`（没有则 `wave`），最长 3.2s，冷却 25s，随后回到 `idle`。
- 兼容性：不新增或修改设置字段；`pet.json`/`state.json`/manifest version 4 与 123 个触发键、66 个独立片段、57 个别名全部不变。右键菜单的切换/安静/隐藏和页面 `menu()` 使用现有 `/api/settings` 校验；点击/拖动只是新的本地交互。

## 0.1 本地安装后的安全重启脚本

- 脚本：`scripts/restart-magpie.sh`，本机软链 `~/.local/bin/magpie-hud-restart`。用法：`magpie-hud-restart [--delay 秒]`，立即返回并打印日志路径 `~/Library/Logs/magpie-hud-restart.log`。
- 流程：写入 `~/Library/LaunchAgents/com.biedongbin.qhud-restart.plist`（`RunAtLoad=true`、`LaunchOnlyOnce=true`，**没有** KeepAlive）→ `launchctl bootstrap gui/$UID` → worker 退出 Magpie、停旧 helper、重开 Magpie、等待 `/health`、按重启前 helper 是否在运行自动 POST `/api/float {open:true}` 恢复悬浮窗；worker 中断时 trap 会确保 Magpie 仍被打开。
- **之前循环重启的原因**：旧版脚本用 `launchctl submit -l … -- bash script --worker` 调度。`launchctl submit` 生成的 job 会被 launchd 反复重跑（`launchctl print` 显示 `runs = 48`，每约 10 秒一次，正好对应 `minimum runtime = 10`），所以 Magpie 被反复退出/重开。已移除所有 `com.biedongbin.magpie-hud-restart.*` 旧 job，改用上述一次性 LaunchAgent；`LaunchOnlyOnce` 成功后 job 会自动卸载。
- 已验证：`QHUD_RESTART_SKIP=1 scripts/restart-magpie.sh --delay 1` 只写入并运行一次（日志出现一条 "test mode"），10 秒后无第二次运行，且不影响正在运行的 Magpie；正式重启日志显示 17:33–17:36 的循环在移除旧 job 后停止，当时 Magpie 0.12.2 / Quota HUD 0.12.2 正常运行（0.13.0 审计版本沿用同一脚本）。

## 1. 交付清单

- 插件版本：`0.13.0`（`package.json`、`CHANGELOG.md`、中英文 README 已更新）。
- 桌宠页面：`web/pet.html`（真实透明视频 + 状态机）。
- 原生窗口：`helper/float.m`（独立透明 `NSPanel`/`PetPanel` + `WKWebView`；0.11.0 已修复 walk/run/jump/leap/fall/land 窗口轨迹早退与销毁清理；0.12.0 增加角色命中检测与点击穿透、拖动落下轮询、原生右键菜单、刷新事件转发）。
- 素材与清单：`web/pets/manifest.json`（**version 4**）+ `web/pets/<character>/*.{mov,webm}`。合计 **66 个独立透明片段 / 123 个动作触发键 / 57 个别名键**；正常轮换可用动作键 21/18/23/16/19/15（按角色顺序，排除复用 idle 片段的别名）。除雷金纳德狐为 **1280×720** 外，其余角色为 640×360；均为 24fps、透明 WebM(VP9-alpha)+MOV(HEVC-alpha)。
- 设置页与服务：`web/index.html`、`web/app.js`、`web/i18n.js`、`server/state.mjs`、`server/service.mjs`（设置、`pet.json`、`/pets/*` 静态媒体/Range 等）。
- 来源与权利说明：`docs/pets/ATTRIBUTION.md`；逐角色记录在 `docs/pets/sources/*.md`（0.11.1 重写 `reginald.md`，新增 `dafeiyu.md`）。需求与实现状态：`docs/desktop-pet-requirements.md`；调研背景：`docs/desktop-pet-research.md`（已标注历史）。
- 预览：`docs/pets/preview.html`、`docs/pets/overview.jpg`、`docs/pets/sheets/<character>.jpg`。额外提供狐狸旧版/新版对比：`docs/pets/reginald-before-after.jpg`。
- 打包产物：`magpie-quota-hud-0.13.0.tgz`（包含全部媒体、代码、署名、来源、预览、拼图、需求/调研说明、`scripts/` 与本说明）。
- 测试：`test/service.test.mjs`、`test/float.test.mjs`（锁屏环境下原生焦点阶段自动跳过；0.12.0 的原生探针新增角色命中椭圆断言；0.12.1/0.12.2 只改网页素材；0.13.0 审计未改运行代码）。

## 2. 六个角色与最终计数

| 角色 | 动作键 | 独立片段 | 别名键 | 3 个签名键 | 额外动作 |
|---|---:|---:|---:|---|---|
| 大肥鱼 `dafeiyu` | 23 | 20 | 3 | bubbles, scared, maid | stretch, yawn, celebrate, eat, bow, whale |
| Tom `tom` | 19 | 9 | 10 | sneak, brake, whistle | angry, laugh |
| 兔八哥 `bugs` | 24 | 16 | 8 | chew, shrug, lean | closeup, eat1, eat2, happy, ball, soccer, dance2 |
| 德鲁比 `droopy` | 19 | 6 | 13 | tip_hat, appear, strength | cheer, sit |
| 大表哥 `muscles` | 20 | 8 | 12 | crack, flex, throw | spit, appear, putcap |
| 雷金纳德狐 `reginald` | 18 | **7** | **11** | tea, monocle, bow | sit |
| 合计 | **123** | **66** | **57** | — | — |

> 每个动作键都能触发；其中 57 个是别名键（复用同一干净片段 + 不同原生窗口运动）。manifest 的每条别名带 `alias: true`、`alias_of`、`note`（57/57）；43 个的 UI 标签含“别名”，其余 14 个由 manifest 元数据标明。各角色独立片段数为 20 / 9 / 16 / 6 / 8 / 7——并非每个角色都有 10+ 个独立片段。每个角色必选 12 通用键、3 个签名键和 `leap`/`peek_side` 变体均齐全；少数签名键的窗口 motion 按内容设为 jump/dance/peek（如 `scared=jump`、`maid=dance`、`appear=peek`）。

### 雷金纳德狐 0.11.1 重做（本次重点）

- **片源升级**：旧版使用 480×346 上传版，现改为 1080p 修复版《Out-Foxed》(1949)（Internet Archive `Hi-Def DROOPY — All 24 Theatrical Shorts Collection (1080p Remastered & 1440p AI UpScale)` 中的 `07 Out-Foxed (1949).m4v`，1482×1080 / ~23.976fps / 约 8:18）。参考图同源。
- **抠像**：逐帧用 macOS Vision `VNGenerateForegroundInstanceMaskRequest`，按橙色像素自动选 Reginald 实例，排除 Droopy；对 Vision 把 Droopy/布袋或桌椅并进同一实例的帧做处理：`sit` 源帧 40 的合并桌子用相邻干净帧掩码修复（复审通过）；`run` 源 41–44 帧的 Droopy/布袋合并无论用邻帧掩码还是 RGB 都留下肉眼可见的黑色/深棕色碎块和尾巴水平刀切，最终**直接裁掉 41–53 帧，只保留无瑕疵的连续前缀 0–40 帧（1.71s）**。`monocle` 改用 1080p 蓝门近景（146.30–147.38s，26 帧 / 1.08s）：蓝绿背景残片去除、保留茶杯/茶碟/单片眼镜、有真实手部动作，避开 146.12–146.21s 的转场残影；该镜头源画面底边切在角色身体上，因此是**近景半身构图**（尾巴完整在画内）。`idle` 往返循环后删除重复端帧，最终 68 帧 / 2.83s，回绕处无相同帧三连（或任何相邻相同帧对）；非待机动作均 `loop:false`、`hold ≤ seconds`。
- **7 个独立片段**（18 动作键 / 11 别名，`walk` 从原来的别名升级为独立片段）：
  - `idle`（端茶待机，68 帧 / 2.83s；36 帧源区间往返循环，删重复端帧）
  - `tea`（喝茶，36 帧 / 1.50s）
  - `walk`（**端杯示意**，48 帧 / 2.00s；画面为站立端杯抬手、不是真实步态，label/note 已如实说明；原生 helper 按 walk 轨迹水平平移）
  - `wave`（举杯致意，54 帧 / 2.25s）
  - `run`（端茶疾跑，41 帧 / 1.71s；仅保留无瑕疵连续前缀，坏帧已裁掉）
  - `sit`（坐姿品茶，54 帧 / 2.25s；去掉桌椅；源帧 40 合并掩码已修复并通过复审）
  - `monocle`（扶单片眼镜（近景），26 帧 / 1.08s；蓝门 HD 近景，真实手部动作，半身构图/源底边裁切）
- 旧版 6 个低清片段已被替换；`docs/pets/reginald-before-after.jpg` 可对照。
- 明细与时间窗见 `docs/pets/sources/reginald.md`。

### 其它角色的 0.11.0 收尾修订（保留）

- **大肥鱼**：官方 10.04s 片段全部完整播放（`hide` 3s、`peek`/`peek_side` 6s 保留窗口动作时长；主动作 hold=10s 量级）；`jump`/`leap` 使用官方《点击回应-开心跃动》（顶部无裁切）；官方 idle 循环。**Tom**：删除 `tom_walk`（骑滑板车飞走且有空帧），walk 复用 run；裁剪 `tom_run`/`tom_hurr`/`tom_fall`/`tom_wave` 去空帧、异常缩放和源头裁切。**兔八哥**：删除错误的 `bugs_ball2`（实为 Daffy Duck 静态图）；`bugs_idle` 往返循环。**德鲁比**：`dh_idle` 往返循环，新增 `sit` 主键，`sleep` 等非待机不循环。**大表哥**：新增独立 `idle`（putcap 戴帽站定区间往返循环），`putcap` 保留为“戴帽整理”动作。**全局**：只有 `idle` 为 `loop:true`，非待机 `loop:false` 且 `hold ≤ seconds`。

## 3. 设置与状态机（与 0.11.0 相同）

- 设置页「桌宠」（0.12.1 起为独立卡片）：显示/隐藏、六个角色、大小（小/中/大）、活跃度（安静/正常/活泼）、允许离开悬浮窗范围；写入 `state.json` 与 `pet.json`，helper 每秒读取并实时生效。
- 连续轮换：当前角色可轮换动作键（排除复用 idle 视频片段的别名）洗牌成一轮，一轮内不重复；每个动作播完直接进入下一个，中途不回 `idle`；整轮播完后回 `idle` 短歇（正常 1.6–4s、活泼 0.9–2.4s、安静 8–16s）再开下一轮；安静只选 `sleep`；减少动态只保留静止动作且不移动窗口；启动或被刷新/拖动打断后也会回到 `idle` 重新排队。
- 原生 helper：独立非激活透明 NSPanel + WKWebView，不抢焦点、点击穿透；角色大小 = `clamp(HUD 宽度 × 0.28, 56, 120) × 大小系数`；站在 HUD 上方（无空间则下方）并跟随移动/缩放/样式；walk/run 水平往返（幅度受 allowLeave 控制）、jump/leap 抛物线、fall/land 下沉回弹、peek/peek-side/hide 真实切换窗口层级到 HUD 下方再平滑回位，60Hz 连续插值；`enabled=false` 时销毁宠物窗口/WebView 并清理。

## 4. 验证记录

### 0.13.0 代码与文档审计（本次）

- **自动检查**：`npm test` → 113 项，112 通过、0 失败、1 跳过；`node --check web/app.js` 与从 `web/pet.html` 提取的内联脚本语法检查通过；`helper/float.m` 用 Cocoa/WebKit 编译、`--check` 返回 `ok`。原生探针的 7 条 `petPointInside` 断言通过。
- **清单/内容一致性**：`web/pets/manifest.json` version 4，共 123 动作键 / 66 独立片段 / 57 别名；仅 `idle` 的 `loop:true`；`hold ≤ seconds`；引用文件全部存在、无未引用媒体；`docs/pets/preview.html` 内嵌 manifest 与 `web/pets/manifest.json` 深度相等。
- **行为复核（针对安装服务页面，隔离 headless Chrome + bridge stub）**：单击后正常轮换键（Reginald 15 个动作）连续播放，整轮内无 `idle.webm`、无 `spin`/`dance`；24.22s 播完 15 个动作才回 `idle`，约 3s 后自动下一轮。此前 17 键与设置卡片等验证保留在下方。
- **测试稳健性**：`test/background.test.mjs` 的 SIGTERM helper 清理检查从固定等待 1.5s 改为最多 6s 轮询，避免并行测试高负载下把正确的清理误报为失败；不改变运行代码或关闭逻辑。
- **文档修正**：需求文档改写为 `docs/desktop-pet-requirements.md`（需求 + 实现状态 + 验收中未达成项）；调研文档标注为历史；`docs/pets/ATTRIBUTION.md` 状态对齐 0.13.0；README 说明独立卡片与连续轮换；补齐正常轮换键数（Reginald 15、Dafeiyu 21 等）；设置页截图 `docs/settings.png` 用当前布局重新生成；npm 包 `files` 纳入需求/调研文档与 `scripts/`。

### 0.12.2 全动作连续轮换验证（保留）

- **排除复用 idle 的别名**：单击后 31 秒的可视动作/片段序列为 `wave(wave.webm) → bow(monocle) → peek(monocle) → run(run) → hide(sit) → fall(run) → monocle(monocle) → land(sit) → peek_side(monocle) → jump(run) → sleep(sit) → leap(run) → tea(tea) → walk(walk) → sit(sit) → idle(24.22s) → land(27.27s) → walk(29.07s)`。整段轮换中**没有任何 `idle.webm`、没有 `spin`/`dance`**，说明中途不再插入只复用待机片段的别名；`idle` 只在一整轮 15 个动作播完后出现（24.22s），约 3 秒后开始下一轮。其余别名（共享 run/sit/monocle 片段但窗口运动不同）仍正常轮换，因此重复片段仍可能作为不同动作出现。
- **点击仍可推进轮换**：单击与自动调度共用同一个洗牌队列；此前连续快速点击 17 次覆盖该角色全部 17 个非 `idle` 动作键的验证在未排除 idle 别名前完成，现在轮换集合会少掉 `spin`/`dance` 两个（视觉与 idle 相同的别名），其余行为不变。
- **轮换语义**：当前角色可轮换动作键（排除只复用 idle 片段的别名；含移动、隐藏、签名、别名；安静/减少动态按规则过滤）进入洗牌包；每个动作完整播放后直接开始下一个；消耗完一轮后 `playIdle('round-rest')`，休息正常 1.6–4s、活泼 0.9–2.4s、安静 8–16s，再开启下一轮。启动、刷新探头、拖动落地等非轮换动作结束后回到 `idle` 重新排队。
- **回归**：`npm test` → 113 项，112 通过、0 失败、1 跳过；0.12.1 的大肥鱼完整片段、设置独立卡片和 0.12.0 的互动/事件测试保持通过。helper 与素材自 0.12.0/0.12.1 后未改。
- 注：轮换包括不依赖 idle 视频的别名动作键（共享 run/sit/monocle 等片段，但原生窗口运动不同）。Dafeiyu 一轮 21 个动作（`hide` 复用 idle 被排除）约需 4–5 分钟（中途可点击跳到下一个）；Reginald 正常一轮 15 个动作约 25–30 秒。

### 0.12.1 点击与设置卡片修订验证（保留）

- **点击反应时长**：隔离服务 + headless Chrome 点击大肥鱼，bridge 收到 `{op:'motion', kind:'signature', duration:10000}`，4.3s 后仍处于 `whale` 动作（视频源 `dafeiyu/whale.webm`，currentTime 4.35s），不再在 3.2s 回 `idle`；`runReaction` 的刷新反应仍传 `maxMs: 3200`，拖动落地的 `nativeReaction` 仍限制 900ms。
- **设置卡片**：headless Chrome 加载 `/settings` 检查 DOM：`#pet-on` 最近的 `section` 标题为“桌宠”，不在 `#floating-title` 所在 section 内；`#pet-characters`、`#pet-size`、`#pet-activity`、`#pet-roam` 全部保留，原绑定 id 未改。
- **回归**：`npm test` → 113 项，112 通过、0 失败、1 跳过；helper 源码未改（仍为 0.12.0 的角色命中/拖动/菜单实现）。角色素材与 manifest version 4 未变。

### 0.12.0 互动与事件验证（保留）

- **自动测试**：`npm test` → 113 项，112 通过、0 失败、1 跳过；原生探针新增 7 条 `petPointInside` 几何断言（角色区命中、透明角/底边重叠区不命中）。`clang -fobjc-arc -O1 -framework Cocoa -framework WebKit helper/float.m` 通过，`--check` 返回 `ok`。
- **页面互动（隔离服务 + headless Chrome，注入 pet/frame native bridge stub）**：中心单击 → 当时从轻动作列表选出的动作（0.12.2 起改为推进全轮换）并收到 `{op:'motion', kind:'signature', duration:…}`，随后回 `idle`；按住移动 6px 以上 → 页面发出 `{op:'petDrag'}`，松手不触发点击；`nativePickup()` → `qpet.state().action='drag'`；`nativeReaction('land',900)` → 收到 `motion land 900` 并回 `idle`；`event('refresh')` → 进入 `peek`，立即第二次返回 `false`（25s 冷却），播完回 `idle`；`menu('next')` 代码顺序切到下一角色，`menu('quiet')` 后 `pet.json` 记为 `quiet`、再切回 `normal`，`menu('trick')` 触发随机动作（0.12.2 起从可轮换动作中选），`menu('hide')` 后 `pet.json` 的 `enabled=false`。所有菜单改动同时写入测试状态目录的 `state.json`/`pet.json`。
- **HUD → helper 事件（隔离 fixture + Chrome 捕获 frame bridge）**：HUD 首屏加载不产生 `petEvent`；调用原生右键菜单的刷新动作（`window.qhudMenu('refresh')`）成功后，frame 桥恰好收到一条 `{op:'petEvent', event:'refresh'}`。
- **原生桌面实测（解锁的 WindowServer 会话；真实系统鼠标事件，隔离 HUD/state 目录）**：在带临时日志的同一源码副本中，合成鼠标左键点击桌宠角色 → 日志出现 `motion kind=signature`（本次为雷金纳德动作）并在 850ms 后回 `idle`；右键角色 → 日志出现原生菜单 `showPetMenu activity=normal`，用键盘选中第一项 → `petMenuPicked next`，`pet.json`/`state.json` 中角色从 `reginald` 改为 `dafeiyu`，页面重新加载新角色；后续拖动测试修复了“助手在 WindowServer 刚接管拖动时就提前触发落地”的时序 bug，改为 50ms 等待鼠标键松开后才落下。实测窗口在按住期间确实移动，松开后回到悬浮窗上方（合成指针的移动距离与真实鼠标略有不同；窗口实际跟随了系统拖动）。最终生产 helper 也按同一合成鼠标流程复验：按当时窗口尺寸，按住期间窗口从 (559,361) 移到 (600,349)，松手 1.6s 后回到 (559,362)（2px 取整/样式重排容差内）；生产 helper 由 `npm test` 的 build 步骤从当前源码编译通过。
- **未变项**：媒体/清单仍为 manifest version 4、7 个狐狸 HD clip 与其它五角色原样；0.11.0 基础验收和 0.11.1 狐狸复核（含独立 PASS 报告）仍然有效。测试只使用隔离 state 目录，未改动用户真实 Magpie 配置。

### 自动测试

- `npm test`：**113 个测试，112 通过，0 失败，1 跳过**（跳过项为既有的非 macOS 条件）。涵盖旧 state 归一化、pet 字段 400 校验、`state.json`/`pet.json`、`/api/state`、`/pets/*` 的 200/206/416/HEAD/Range/路径穿越/405。
- 夜间锁屏（`CGDisplayIsAsleep=1`、`CGSSessionScreenIsLocked=1`）下 WindowServer 无法让窗口成为 key window；`test/float.test.mjs` 的原生探针在显示器睡眠时跳过焦点阶段并打印 `focus check skipped: display asleep`。未锁屏时仍执行完整检查。

### 0.11.0 基础验收（保留）

- 两轮独立验收（`accept-code`、`accept-visual`）对 manifest version 3 / 65 片段快照均给出 **PASS、阻塞项 none**：helper 60Hz 窗口轨迹（jump/walk/run/fall/land/leap/peek/hide/peek-side 全部生效）、启停、设置/状态机、Chrome/WKWebView 六角色、`npm test`、全部媒体空帧 0/四边触边 0/MOV alpha 正常、预览/包/文档一致。
- 当时修复的阻塞项：helper 窗口运动早退、Dafeiyu 动作不可见与 jump 顶部裁切、Tom 空帧/缺头/异常缩放、`bugs_ball2` 错误角色、循环接缝、Reginald monocle 竖线、预览/包/文档不同步。原始报告保存在 `/tmp/pet-accept-code/REPORT.md` 与 `/tmp/pet-accept-visual2/REPORT2.md`。

### 0.11.1 狐狸重做验证（保留）

- **媒体规格**：7 个新 WebM 均 1280×720/24fps，时长/帧数为 idle 68 帧/2.83s、tea 36/1.50s、walk 48/2.00s、wave 54/2.25s、run 41/1.71s、sit 54/2.25s、monocle 26/1.08s；manifest 引用齐全、无缺失/多余文件、无旧版 640×360 狐狸文件；7 个新 MOV 用 AVFoundation 验证 alpha（透明区/全不透明区/半透明区均存在，`alphaInfo` 为预乘首通道）。每个 WebM 全帧扫描：**空帧 0**；在归一化画布上四边无 alpha 触边。`idle` 循环回绕相邻帧完全相同对为 0（回绕帧差 3.0027，正常相邻帧差 3.0025/2.8399）；`monocle` 26 帧全部不同、平均帧差约 2.703（非静止）；`run` 只含干净前缀；`sit` 无桌椅/异常帧。
- **清晰度**：1080p 源 + Vision 抠像 + 1280×720 输出；角色高度约 528px（画布 73.3%），在宠物实际显示尺寸（角色高 100px/150px）下，新 idle/run/monocle 相比旧 640×360 版本明显更清晰、边缘更干净。旧/新对比保存在 `docs/pets/reginald-before-after.jpg`。
- **浏览器**：Chrome 逐动作触发 Reginald 的 `idle/tea/walk/wave/run/sit/monocle/peek/jump`，全部 `.webm?v=4`、`readyState=4`、1280×720、无 error，时间前进；WKWebView 同样逐个动作（`idle/tea/walk/wave/run/sit/monocle/peek/jump`）全部 `.mov?v=4`、`readyState=4`、1280×720、无 error。预览页 `docs/pets/preview.html` 内嵌 manifest version 4，Reginald 7 个独立片段全部可播放。
- **独立复核**：第一轮狐狸独立视觉复核给出“清晰度 PASS”，但列出阻塞项——run 邻帧修补帧残留黑块与尾巴水平刀切、monocle 原全身镜头基本静止且源画面左侧裁掉尾巴、idle 回绕 3 帧冻结。已按上述方案修复（run 裁掉坏帧保留 41 帧连续前缀、monocle 改用蓝门近景 = 26 帧动态半身、idle 删重复端帧）。**第二轮复审结论：PASS，无阻塞项**（由独立复核方 fox-review 对最终 manifest version 4 快照复核：run 仅干净连续帧、无黑块/刀切；monocle 26 帧有真实抬杯/转头/抬手指动作、无尾巴硬切/无蓝绿背景残留，半身底边裁切在 label/note 中说明后被接受；idle 无重复/冻结；walk 的标签与说明被接受；WebM/MOV 时长、alpha、预览和文档均一致）。报告在 `/tmp/fox-review/REPORT.md`。其它五个角色与引擎沿用 0.11.0 的独立验收结果。
- **包**：`magpie-quota-hud-0.11.1.tgz` 内 manifest/helper/媒体/文档与仓库一致（version 0.11.1；manifest version 4）。复审之后仅可能有文档措辞修正；manifest/媒体/代码变更都会重新打包。

## 5. 已知限制（如实说明）

- **独立片段数仍不足 10+**：Dafeiyu 20、Bugs 16、Tom 9、Muscles 8、Reginald 7、Droopy 6；其余触发键是别名 + 原生窗口轨迹。动作键数量为 18–24，别名已在 manifest/标签/来源文档标注。
- **雷金纳德狐**：`monocle` 使用蓝门近景半身构图（源画面底边裁切）；`walk` 的画面是站立端杯抬手、不是真实步态（label 已改“端杯示意”，原生窗口按 walk 轨迹平移）；`run` 为保证无瑕疵只保留 41 帧 / 1.71s 连续前缀；`sit` 源帧 40 的合并桌椅掩码用邻帧修复（复审通过）。其它狐狸镜头为 1080p 修复版，画风仍保留原动画线条。
- **大肥鱼**非待机动作播放约 10s 完整片段（最长 10s），有前摇；**Tom/Bugs** 为贴纸转码，存在半身/变装/道具构图；**Droopy/Muscles** 为 480p 老动画抠像；画风与清晰度不统一，均在来源文档/素材说明中披露。
- **0.12.x 互动边界**：命中区是角色中央椭圆（宽 34%/高 36% 半径），极端的尾巴/道具尖端可能不命中，椭圆内少量透明像素也可能接住鼠标事件；`ignoresMouseEvents` 每 33ms 切换，快速划过边缘存在最多一帧的命中窗口。没有关闭互动的设置项；没有独立的“被拎起”姿势（拖动时暂停视频，松手播 `land`）；拖动释放后落回 HUD 上方而非停在释放处；点击或自动轮换都会完整播放动作并直接进入下一个（大肥鱼 10s 动作完整可见；Dafeiyu 一轮约 21 个动作、需 4–5 分钟，期间可随时点击跳至下一个；整轮播完才会短暂回 `idle`），刷新反应仍限制 3.2s；复用 idle 片段的别名不进轮换（否则看起来像中途回到待机），共享其它片段的别名仍会在轮换中作为不同窗口运动出现；刷新反应在动作中或安静/减少动态下跳过，不在刷新时打断动作；长时间无操作后偏向睡觉的权重、窗口移动追逐触发仍未实现。右键菜单固定四项，语言文件没有对应语言时回退中文。

- **锁屏窗口列表**：锁屏/睡眠时 CGWindowList 会保留已隐藏窗口的 onscreen 条目（普通 NSWindow 最小复现同样如此），不能据此判定可见残留；解锁环境下的焦点阶段与启停实机仍需复核。
- **版权**：除大肥鱼（CC BY-NC-SA 4.0，非商业）外，其余五角色素材（包括新版狐狸）均为公开来源的版权角色素材，未取得授权，仅限本地桌宠使用；公开再分发/商用需替换或取得许可。
- **安装**：未自动替换你机器上的真实 Magpie 插件目录；请通过 Magpie 插件安装入口/更新或使用本地方法安装新包后重开插件页面。

## 6. 如何查看

- 动作库预览（直接打开）：`open docs/pets/preview.html`；静态总览：`docs/pets/overview.jpg`；狐狸旧/新对比：`docs/pets/reginald-before-after.jpg`。
- 本地开发服务：`QHUD_STATE_DIR=/tmp/qhud-dev node server/main.mjs --port 3477` → `http://127.0.0.1:3477/settings`。
- 安装包：`magpie-quota-hud-0.13.0.tgz`（`npm pack` 产物）。当前机器上 Magpie 安装目录中的版本可能仍是旧版，未自动替换；安装新包并重开插件页面后生效。
