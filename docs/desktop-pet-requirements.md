# 桌宠需求与实现状态（0.13.0）

> 本文是原 v1 设计稿的 0.13.0 审计版：保留需求目标，并把与最终实现不一致的设计设想改成实际状态。运行、素材与验证细节以 `docs/desktop-pet-delivery.md` 和 `web/pets/manifest.json` 为准。
>
> 结论：六个角色的真实透明动画桌宠已实现并可用；交互、事件反应、设置独立卡片与本地安装重启脚本均已落地。未实现项集中列在“未实现与设计偏离”。

## 1. 目标与定位

桌宠是独立于悬浮窗的透明覆盖层：有真实动画片段、窗口轨迹和状态机，站在/藏在悬浮窗附近，不抢键盘焦点，空白区域不拦截鼠标；用户可通过点击、拖动和右键菜单与它互动。

## 2. 六个角色与素材计数（manifest version 4）

| 角色 | 独立片段 | 动作键 | 别名键 | 3 个签名键 | 额外动作 |
|---|---:|---:|---:|---|---|
| 大肥鱼 `dafeiyu` | 20 | 23 | 3 | bubbles, scared, maid | stretch, yawn, celebrate, eat, bow, whale |
| Tom `tom` | 9 | 19 | 10 | sneak, brake, whistle | angry, laugh |
| 兔八哥 `bugs` | 16 | 24 | 8 | chew, shrug, lean | closeup, eat1, eat2, happy, ball, soccer, dance2 |
| 德鲁比 `droopy` | 6 | 19 | 13 | tip_hat, appear, strength | cheer, sit |
| 大表哥 `muscles` | 8 | 20 | 12 | crack, flex, throw | spit, appear, putcap |
| 雷金纳德狐 `reginald` | 7 | 18 | 11 | tea, monocle, bow | sit |
| 合计 | **66** | **123** | **57** | — | — |

- 每个角色都有 12 个通用动作键（idle, walk, run, jump, fall, land, peek, hide, sleep, wave, spin, dance）、3 个签名键和 `leap`/`peek_side` 变体；并非每个角色都有 10+ 个独立片段，别名复用同一片段配合不同原生窗口运动。
- 素材：Dafeiyu 来自 dsh-pet 官方片段；Tom/Bugs 来自公开贴纸转码；Droopy/Muscles 来自 Internet Archive 动画抠像；Reginald 为《Out-Foxed》1080p 修复版重制（1280×720），其余为 640×360。逐角色来源、时间窗和权利说明见 `docs/pets/sources/` 与 `docs/pets/ATTRIBUTION.md`。
- 权利：Dafeiyu 形象为 CC BY-NC-SA 4.0（署名、非商业、相同方式共享）；其余五个角色是公开来源的版权角色素材，未取得授权，仅限本地展示，不应公开再分发或商用。

## 3. 动作调度（最终实现）

- **连续洗牌轮换**：按角色、activity（安静/正常/活泼）、`prefers-reduced-motion` 过滤后的可用动作键（排除显式列出的 idle 复用别名）组成一轮洗牌包；一轮内每个动作只出现一次，全部播完才重新洗牌。
- 复用 `idle` 视频片段的别名（如 Reginald 的 `spin`/`dance`、Dafeiyu 的 `hide`、Droopy 的 `peek`/`peek_side`）不进入轮换，也不进入“随机表演”候选；否则轮换中途看起来像回到第一个动作。它们仍是 manifest 中可触发的动作键。
- 每个轮换动作**完整播放后直接开始下一个动作**，中途不回到 `idle`。整轮播完、启动、刷新探头或拖动落地后才回到 `idle` 短暂休息：正常 1.6–4s、活泼 0.9–2.4s、安静 8–16s，再开始下一轮。
- 单击角色立即推进同一个轮换队列，并从该动作继续自动连续轮换。
- 安静模式只选择 `sleep`；减少动态只选择静止动作（idle/sleep/wave/signature 类），不移动窗口。
- 当前轮换规模（正常、排除 idle 复用别名）：Dafeiyu 21、Tom 18、Bugs 23、Droopy 16、Muscles 19、Reginald 15 个动作键。Dafeiyu 的 10s 动作完整播放，一轮较长，期间可点击跳到下一个。
- 随机表演（右键菜单）从当前可轮换动作中随机选一个，播完回 `idle`。

## 4. 移动、窗口层级与样式

- 原生 helper 用独立非激活透明 `NSPanel`（`PetPanel`）+ `WKWebView`；位置以屏幕坐标计算，悬浮窗移动/缩放/场景切换时重新计算家位置并跟随。
- 角色大小：`clamp(HUD 宽度 × 0.28, 56, 120) × 小/中/大系数`；片段为 16:9 画布，角色约占 73.3% 高度，站在 HUD 上沿，空间不足时挂到下方；五种悬浮样式（card/glass/compact/list/numbers）都通过实际 HUD 尺寸参与计算。
- 原生窗口轨迹（60Hz 插值，不是逐帧自由物理模拟）：walk/run 在 `allowLeave` 控制下水平往返；jump/leap 抛物线；fall/land 下沉回弹；peek/peek-side/hide 真正将桌宠窗口 `orderWindow:below` 到 HUD 下方，再平滑回到上方。移动是连续坐标插值，没有窗口瞬移。
- 命中与焦点：`PetPanel` 不能成为 key/main window；30Hz 根据鼠标是否落在角色中央命中椭圆（画布宽 50%、底起 45% 为中心，半径宽 34%、高 36%）切换 `ignoresMouseEvents`。透明画布边缘和与 HUD 重叠的脚部带保持点击穿透；隐藏在后层时不启用命中。

## 5. 交互（最终实现）

- **单击**：指针落在角色命中带时，推进并播放轮换队列中的下一个动作；动作中点击可立即打断并跳到下一个。播放完整片段，不再有 3.2s 点击截断。
- **拖动**：按住角色并移动超过 6px 进入原生 WindowServer 窗口拖动；拖动期间页面暂停计时、helper 忽略动作时序并停止复位；等待真实鼠标键松开后，播 `land` 并用落地轨迹回到 HUD 上方（小幅回弹）。页面异常时有 12s 兜底回到 idle。
- **右键**：原生菜单，含 `切换角色`（按 manifest 顺序循环）、`安静模式 / 恢复正常`、`随机表演`、`隐藏桌宠`，按语言文件本地化（en / zh-TW / ja / de，其余回退中文）；操作通过页面自带 control token 写入现有 `/api/settings`，helper 1s 内通过 `pet.json` 采纳。安静模式恢复时回到进入安静前的活跃度。
- 默认不抢键盘焦点；不提供关闭交互的设置项。单击/拖动只作用于角色的命中椭圆，透明区域不挡下方应用。

## 6. 事件反应

- HUD 对 `data.accounts` 去除 `readAt`、`todayTokens`、`freshness` 等易变字段后计算签名；首次加载不发事件；手动刷新或配额读数变化时通过原生 frame 桥发送 `{op:'petEvent', event:'refresh'}`。
- helper 转发给桌宠页；仅在 `idle`、非安静、非 reduced-motion 时播放最多 3.2s 的 `peek`（没有则 `wave`），25s 冷却，随后回到 `idle`。刷新事件不会打断正在播放的动作。

## 7. 设置

- 设置页「悬浮窗」卡片管理 HUD 窗口、透明度、样式、今日 Token 显示、读取/自动刷新间隔与账号选择。
- 桌宠设置是右栏**独立的“桌宠”卡片**：显示/隐藏、六个角色、大小（小/中/大）、活跃度（安静/正常/活泼）、允许离开悬浮窗范围。
- 设置持久化到 `state.json` 与 `pet.json`；helper 每秒读取并实时应用；关闭后销毁桌宠窗口/WebView/timers（HUD helper 自身仍按设计常驻）。

## 8. 性能与实现边界

- 渲染方案是**预渲染真实透明动画片段**（HEVC-alpha MOV 给 WKWebView、VP9-alpha WebM 给浏览器）+ 原生窗口位移，不是矢量分层骨架或 Live2D/Spine 骨骼。动作本身按 24fps 片段播放，窗口轨迹按 60Hz 插值。
- 额外常驻开销：30Hz 命中测试定时器、helper 1s 设置轮询；helper 源码在 `helper/float.m`。没有专门的 CPU/电量基准结论。
- `prefers-reduced-motion` 保留静止动作并跳过刷新反应；安静模式只 `sleep`，但仍可点击触发轮换（安静模式下候选只有 sleep）。

## 9. 验收状态

- [x] 六个角色可切换，角色/动作库有明显差异（设置、右键菜单、manifest）。
- [x] 每个角色 18–24 个动作触发键，含 3 个签名键；但动作数不等于独立片段数（66 个片段 / 57 个别名已在文档标注）。
- [ ] “每个动作之间有过渡动画”：实际是片段间直接切换，只在每轮结束/启动时回到 idle 休息，没有额外交叉淡入淡出或过渡片段。
- [x] 具备多个跳出/探出窗口与藏到窗后的动作键及原生窗口层操作（jump/leap/fall/land、peek/peek_side/hide）。
- [x] 窗口轨迹连续可见，无窗口瞬移（原生 60Hz 插值；0.11.0 验收）。
- [x] 五种悬浮样式下按 HUD 尺寸计算位置/大小，不挡 HUD 内容（helper `petHomeFrame`/`petWindowSize`；0.11.0 验收）。
- [x] HUD 移动/缩放/屏幕切换时桌宠跟随，不卡死（`windowDidMove`/`windowDidResize`/`petHudChanged`；原生探针覆盖）。
- [x] 关闭桌宠后销毁桌宠窗口/WKWebView/timers，无残留桌宠窗口；helper 进程仍为 HUD 常驻（不含“退出 Magpie”场景的独立进程测量）。
- [x] 单击、拖动、右键菜单、持久化、额度刷新反应、独立设置卡片与连续动作轮换（本轮 headless Chrome + 原生 helper 探针验证，详见交付说明）。
- [ ] 安静模式 CPU 占用基准、低电量下降帧率（未测/未单独实现）。

## 10. 未实现与设计偏离（如实列出）

- 长期无操作后的睡眠/发呆权重、HUD 移动/刷新触发“追过去/被甩下”的额外行为系统未实现；刷新只看一眼已在实现范围内。
- 没有自由重力物理、自由漫游或窗口攀爬让角色随意离开 HUD；活动范围围绕 HUD，`allowLeave` 只影响原生 walk/run 的摆动幅度。
- 没有关闭点击/拖动/右键互动的设置项；拖动中没有独立“被拎起”姿势，松手后固定落回 HUD 上方，不停在释放位置。
- 没有矢量骨架/Live2D；原“必须提供分层立绘或逐帧序列”的资产门槛已被“真实预渲染透明视频片段”方案取代。
- 未增加动作间过渡动画/交叉淡化；有的动作共享片段（不同原生窗口运动），视觉上可能重复。
- 版权：除大肥鱼（CC BY-NC-SA 4.0）外，其余角色仅有公开来源的版权素材，未取得授权，不能公开再分发或商用。

## 11. 非目标

不做 3D、不做语音、不做养成数值；不做全屏自由 roaming；不直接使用受版权保护的官方立绘；不把无授权的角色素材公开再分发或商业化。

## 12. 参考与工具

- 交付与验证记录：`docs/desktop-pet-delivery.md`
- 素材来源与权利：`docs/pets/ATTRIBUTION.md`、`docs/pets/sources/*.md`
- 预览：`docs/pets/preview.html`、`docs/pets/overview.jpg`、`docs/pets/sheets/*.jpg`
- 安装后安全重启工具：`scripts/restart-magpie.sh`（本机软链 `~/.local/bin/magpie-hud-restart`，一次性 LaunchAgent，日志 `~/Library/Logs/magpie-hud-restart.log`）
