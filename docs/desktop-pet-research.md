# 开源桌宠调研：它们到底怎么做动画

> 时间：2026-12-15。调研对象来自 Magpie 插件市场（`magpie-dafeiyu`）与 GitHub 公开仓库。
>
> **0.13.0 审计注**：这是 0.11.0 之前的调研记录，文中“市场没有内嵌动画桌宠的插件”“建议的下一步/询问是否接受”等是当时现状与提议，已被后续实现取代。实际采用方案 A（真实预渲染透明片段 + 原生窗口位移）：Dafeiyu 使用 dsh-pet 官方片段，Tom/Bugs 使用公开贴纸转码，Droopy/Muscles 从 Internet Archive 动画抠像，Reginald 从 1080p 修复版《Out-Foxed》重制；最终为六角色、123 键、66 独立片段、57 别名，详见 `docs/desktop-pet-requirements.md`、`docs/desktop-pet-delivery.md` 与 `docs/pets/ATTRIBUTION.md`。

## 结论先行

成熟的桌宠**没有**用“单张平面图 + CSS/transform 换位置 + clip-path 切层”这种做法。只有两条路：

1. **预渲染整段动作**（视频或逐帧图）：角色每个动作是一段已经画好的动画，程序只负责播放、调度和移动窗口。代表：蓝色大肥鱼 / dsh-pet、clawd-on-desk。
2. **骨骼/网格实时驱动**（Live2D / Spine）：有专门拆好层、补好遮挡面的模型，运行时按骨骼关键帧变形。代表：BongoCat、ArkPets。

## 1. 蓝色大肥鱼桌宠 / dsh-pet（最值得抄）

- 仓库：<https://github.com/Bai-Cute/big-blue-fish-desktop-pet>（约 432★）、素材源头 <https://github.com/PC2005-cloud/dsh-pet>（MIT）
- 动画数量：106 段（dsh-pet 仓库内有 115 个 `.webm`）
- 每个动作 = **一段独立的透明视频**（VP9-alpha WebM，1280×720 / 60fps），不是帧拼图，也不是整图位移
- 完整制作链（`dsh-pet/MAKE-YOUR-OWN-PET.md`）：
  1. 用 AI 视频工具（可灵、Runway、豆包）按提示词生成 10 秒 **纯绿幕 #00FF00** 视频；角色位置、大小固定，首尾回到标准站姿
  2. `ffmpeg` + HSV 色相抠像（或 PR 手工遮罩）→ 透明视频
  3. 归一化到统一画布、脚底/站姿居中
  4. 编码 VP9-alpha WebM；**macOS / Safari 另出 HEVC-with-alpha `.mov`**（Safari/WKWebView 不认 WebM alpha，会显示黑底）
- 调度：`animations.json` 给每个动作配 `Pool`（Event/Idle…）、`Weight`、`Festival`、`RadiusDays`；按时间、饭点、节日、点击/拖动实时加权抽取；一段播完再接下一段
- 播放端：WPF/Avalonia + 随包 GStreamer（macOS 用 VideoToolbox VP9 硬解）；透明区域可点到后面的桌面
- 许可：**代码 MIT；大肥鱼形象本身是 CC BY-NC-SA 4.0（署名、非商业、相同方式共享）**。Magpie 市场条目 `magpie-dafeiyu` 就注明素材来自 dsh-pet、仅限非商用，而且它只是一个“引导页”，不打包桌宠本体

## 2. BongoCat（约 25k★）

- 仓库：<https://github.com/ayangweb/BongoCat>（Rust + Tauri）
- 动画方式：**Live2D Cubism**。仓库里有 `crates/bongocat-live2d-playback`（解析 model3.json、motion clip、表情、物理），模型可导入更换
- 特点：真正的骨骼变形，任意动作可实时混合；代价是需要 Live2D 模型 + Cubism 运行时/授权

## 3. ArkPets（约 1.2k★）

- 仓库：<https://github.com/isHarryh/Ark-Pets>（Java）
- 动画方式：**Spine 骨骼动画**（`SkeletonLoader` / `SpineRenderPass`，明日方舟基建小人资源：`.skel` + `.atlas`）
- 物理：重力、摩擦、拖拽、可站在窗口边缘、桌宠之间相互排斥
- 代价：需要带版权/授权的 Spine 模型

## 4. clawd-on-desk（约 6.9k★）

- 仓库：<https://github.com/rullerzhou-afk/clawd-on-desk>（Electron）
- 动画方式：**像素风逐帧序列/GIF**，每个状态一组帧；12 个状态由 agent hooks 驱动
- 特点：动作简单但节奏、状态机、点击反馈、迷你模式（从屏幕边缘探头）做得很完整
- 代价：像素风素材需自绘或逐帧生成

## 5. Magpie 市场里的 DaFeiYu

- 条目：`magpie-dafeiyu`（page 类型）——只是“蓝色大肥鱼桌宠”的使用指南页，桌宠本体是独立 App，市场页不启动它
- 说明：Magpie 插件市场目前没有直接内嵌动画桌宠的插件；桌宠作为独立透明窗口/App 是主流

## 对我们插件的直接结论

我们的悬浮窗是 macOS 原生 helper + WKWebView。WKWebView **不支持 VP9-alpha WebM**（会黑底），所以不能直接照搬 WebM 播放。

可行方案（按推荐度）：

### A. 预渲染动作片段（和 dsh-pet 同路）

- 每个角色每个动作一段透明视频/帧序列；统一画布、脚底锚点
- macOS 用 **HEVC-with-alpha `.mov`**（WKWebView 原生支持）或用现有 PNG 帧序列 + Canvas 播放
- 状态机、权重、点击/拖动反馈参考 dsh-pet
- **大肥鱼**：可直接用 dsh-pet 的 115 个透明 WebM（MIT 仓库，形象 CC BY-NC-SA 4.0，需署名、非商业）；转成 HEVC-alpha 或 APNG 后即可给 WKWebView 播放 —— 立刻拥有 100+ 真实动作
- **Tom / 兔八哥 / 德鲁比 / 大表哥 / 雷金纳德狐**：需要自己的动作片段。可用 AI 视频（图生视频，绿幕 → 抠像 → 透明）照 dsh-pet 的链制作；当前本机 `agy` 的 `generate_image` 只能出静态图（已验证：wave 过关，walk 两轮 FAIL），但 `agy` 的伙伴插件里有 **Kling AI**（`antigravity-plugins-partners/plugin/kling-ai`，MCP `https://kling.ai/mcp/plugin`，需要登录 Kling Global 账号并有额度），安装后即可做图生视频

### B. Live2D / Spine 骨骼

效果最好、最轻量，但需要每个角色一套分层/绑定好的模型。现有开源模型里没有这五个经典角色的可用授权模型，成本最高。

### C. 单层整图形变（不切层）

只能呼吸、跳动、倾斜，不能挥手/走路；不是“动画”，不推荐。

## 建议的下一步

1. 先定大肥鱼：用 dsh-pet 的 115 个现成动作（chibi 画风、CC BY-NC-SA 4.0）还是坚持之前那张立绘（需要另行生成动作）？
2. 其他五个：是否接受用 Kling AI（需登录/消耗额度）按 dsh-pet 的绿幕链生成动作视频？
3. 选定后：建立「动作片段」管线（绿幕 → 抠像 → 归一化 → HEVC-alpha MOV / APNG），再做透明窗口 + 状态机 + 窗口遮挡。
