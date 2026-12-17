<p align="center">
  <img src="https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/page/icon.svg" width="96" alt="额度悬浮窗图标" />
</p>
<h1 align="center">额度悬浮窗 · Quota HUD</h1>
<p align="center">把每个 Magpie 账号的额度、用量与余额周期放在桌面和 Claude Code 状态栏里。</p>
<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/English-Read_in_English-blue?style=for-the-badge" alt="English" /></a>
</p>
<p align="center">
  <img src="https://img.shields.io/npm/v/magpie-quota-hud?style=flat-square&label=version&color=blue" alt="npm 版本" />
  <img src="https://img.shields.io/npm/dm/magpie-quota-hud?style=flat-square&label=downloads%2Fmonth" alt="npm 每月下载" />
  <img src="https://img.shields.io/npm/dt/magpie-quota-hud?style=flat-square&label=total%20downloads" alt="npm 总下载" />
  <img src="https://img.shields.io/npm/l/magpie-quota-hud?style=flat-square&label=license" alt="MIT" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/magpie-插件-blueviolet?style=flat-square" alt="Magpie 插件" />
  <img src="https://img.shields.io/badge/语言-English_·_简体中文_·_繁體中文_·_日本語_·_Deutsch-green?style=flat-square" alt="五种界面语言" />
</p>

> 把 Magpie 已经拿到的额度变成桌面悬浮窗和 Claude Code 状态栏：五种样式、透明度实时可调、读数时间诚实可见，界面跟随 Magpie 的语言。

[![Quota HUD demo](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/videos/magpie-quota-hud-zh-CN.gif)](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/videos/magpie-quota-hud-zh-CN.mp4)

**[观看中文演示](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/videos/magpie-quota-hud-zh-CN.mp4)** · [English demo](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/videos/magpie-quota-hud-en.mp4)

## 10 秒了解

1. **让额度一直可见。** 一个小悬浮窗显示每个 Magpie 账号的订阅或 Key 余额用了多少、多久后重置，以及读数是否新鲜。
2. **同样的数字放进 Claude Code。** 追加到状态栏、只替换原 HUD 的额度片段、从零创建状态栏，或恢复原配置。
3. **按你的习惯来。** 五种样式、两个透明度滑块、每个列表独立的账号选择与排序，再加右键菜单——都不需要离开桌面。

![五种悬浮样式](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/floating-styles.png)

## 功能

| 能力 | 说明 |
| --- | --- |
| 五种悬浮样式 | **卡片**、**玻璃**、**紧凑**、**列表**、**数值**。数值样式不显示标签，只显示百分比，并按周期固定颜色（5 小时 / 周 / 月 / 日）。样式与窗口位置会记住。 |
| 独立透明度 | 背景与内容透明度分别调节；拖动滑块时悬浮窗实时变化，不必重启。 |
| 右键菜单 | **打开 Magpie**（已运行时切到前台，未运行时启动并进入插件页）、**刷新数据**、**退出**。 |
| 双击快捷操作 | 双击账号行刷新数据；双击账号 logo 打开 Magpie。单击仍然是切换 Magpie 原生菜单栏面板。 |
| 设置页 | 打开/关闭悬浮窗、查看真实运行状态、选样式、设读取间隔、选账号与排序，以及管理 Claude Code 状态栏。 |
| 账号状态感知 | 自动过滤已停用的服务商、Key、登录和订阅插件；新增账号可以自动纳入。 |
| 今日 Token | 可选：在每个账号的额度后显示今天已用的 Token 总数（输入 + 输出），格式如 `389M`、`3.98M`、`39.8M`、`1.91B`。可在设置里开关。 |
| 桌宠 | 可选的透明桌宠：六个角色（大肥鱼、Tom、兔八哥、德鲁比、大表哥、雷金纳德狐），每个角色有 18–24 个动作触发键——行走、奔跑、跳跃冲出窗口、探头、藏到窗后、睡觉、挥手、转圈、跳舞与角色签名动作。全部角色合计 123 个触发键，由 66 个独立透明动画片段承载；复用同一干净片段并配合原生窗口运动的触发键在 manifest 与素材说明中标为别名。WKWebView 播放 HEVC-alpha MOV，浏览器播放 WebM。大小随悬浮窗缩放（小/中/大），可调活跃度（安静/正常/活泼）并选择能否离开窗口附近。桌宠会把当前可用动作洗牌后连续轮换（动作之间不回到待机，整轮播完才短暂待机；只复用待机片段的别名不会再插进轮换里造成“回到第一个”的假象），点一下角色也会立即推进这个轮换；按住拖动可以把桌宠拎起来（松手落回悬浮窗上方），右键有原生菜单（切换角色、安静模式、随机表演、隐藏），额度刷新时还会好奇地探头看一眼。 |
| 关于本机 | 设置页展示插件版本、服务与网关端口、安装/状态目录、运行环境、系统、语言和状态栏模式，并可一键复制诊断信息。 |
| 诚实的读数 | 旧读数、未知时间、刷新失败、离线回退都会明确标记并带上时间，不会伪装成新鲜数据。 |
| 自动刷新 | 当最新读数早于所选间隔（5/10/15/30 分钟或关闭）时，请 Magpie 去刷新服务商数据；最多每分钟一次，且不会在另一次刷新进行时叠加。 |
| Claude Code 状态栏 | 追加额度、只替换可识别的额度片段并保留 HUD 其余内容、创建新状态栏，或恢复原配置；网关不可达时回退到最近一次成功读取。 |
| 跟随 Magpie 语言 | 悬浮窗、设置页、启动器和原生右键菜单都跟随 Magpie 的语言设置：English、简体中文、繁體中文、日本語、Deutsch。 |

> 桌宠角色素材与许可说明见 [docs/pets/ATTRIBUTION.md](docs/pets/ATTRIBUTION.md)。大肥鱼（Q 版）来自 PC2005-cloud/dsh-pet，形象许可 CC BY-NC-SA 4.0（署名、非商业）；Tom、兔八哥、德鲁比、大表哥、雷金纳德狐为公开来源的版权角色素材，仅用于本地展示，未获授权，请勿公开再分发或商用。

### 给 OpenCode 用户

这是一个 **Magpie 页面插件**，不是 OpenCode 插件。npm 元数据里带了 OpenCode 关键字，只是方便在 npm 搜索额度工具时找到它；实际运行在 Magpie 里：从 Magpie 的插件页安装，然后在侧边栏打开 **额度悬浮窗**。Claude Code 状态栏是可选的。

## 环境要求

- 本机运行 [Magpie](https://usemagpie.ai)，且至少有一个会报告额度或余额的账号。
- Claude Code 可选，只有状态栏功能需要。

设置页与 Claude Code 状态栏在 Magpie 支持的任何系统上都能用；悬浮窗目前是 macOS 原生 helper，其他系统仍可使用同一个设置页。

## 安装

### 从 Magpie 插件市场

打开 **Magpie → 插件**，搜索 **Quota HUD**，在 **Pages / 页面** 分类里安装。然后在侧边栏打开 **额度悬浮窗**。

### 从 npm

```sh
magpie plugin add magpie-quota-hud
```

包名：[`magpie-quota-hud`](https://www.npmjs.com/package/magpie-quota-hud)。更新：`magpie plugin update`。

## 第一次使用

1. 在 Magpie 侧边栏打开 **额度悬浮窗**，进入设置页。
2. 选择要显示的账号、顺序和样式。
3. 点 **打开悬浮窗**（按钮文字跟随 Magpie 的语言）。窗口出现后可以拖到任意位置。
4. 需要的话，在同一页配置 Claude Code 状态栏。

在 macOS 上窗口由内容决定大小，不能拖边缩放，所以五种样式都不会出现滚动条。拖动是移动位置，位置会保存。

## 悬浮窗操作

| 操作 | 结果 |
| --- | --- |
| 单击账号行 | 切换 Magpie 原生菜单栏面板（等价于 `magpie panel`）。 |
| 双击账号行 | 立即刷新数据。 |
| 双击账号 logo | 打开 Magpie：已运行只切前台，未运行则启动并进入插件页。 |
| 右键任意位置 | 打开 Magpie / 刷新额度 / 退出。 |
| 拖动 | 移动窗口，位置会自动记住。 |

数值样式的颜色按周期固定，而不是按列：5 小时蓝色、周紫色、月橙色、日绿色，其他粉色。

## 设置页

设置页由插件自己提供（`http://127.0.0.1:3483/settings`），并嵌入 Magpie 的插件页。

- **悬浮窗**：开关、真实运行状态、样式、读取间隔、自动刷新、背景与内容透明度。
- **显示的账号**：选账号与顺序；**自动显示全部账号** 会把新账号也纳入。
- **状态栏**：勾选账号、用 ↑/↓ 排序、保存草稿，然后追加 / 替换 / 创建 / 恢复。
- **桌宠**（设置页里独立一张卡片）：显示/隐藏、六个角色、桌宠大小（小/中/大）、活跃度（安静/正常/活泼）、是否允许离开悬浮窗范围。

![设置页](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/settings.png)

## Claude Code 状态栏

三种用法：

- **追加** —— 保留原状态栏，在末尾加上所选额度。
- **替换额度部分** —— 保留原 HUD 的模型、上下文等内容，只替换能识别的额度片段。
- **创建** —— 当前没有其他状态栏命令时，创建一个只显示所选 Magpie 额度的状态栏。

**恢复** 会把插件改动前的配置放回去。

状态栏用 1.1 秒预算读取 Magpie 网关，与选中的原命令并行执行；网关不可达时回退到最近一次成功读取，而不是导出时的旧快照。成功刷新过的读数不会被丢掉。

## 隐私与安全

- **只监听本机。** 服务监听 `127.0.0.1:3483`（可用插件 `port` 选项改端口）。所有 `/api/*` 与 `/control/*` 都要 per-process token，只有插件自己的页面能从 HTML 里拿到；非 JSON 请求体返回 `415`，并校验 Host/Origin。
- **不自己访问服务商。** 额度数字来自本机 Magpie 网关；唯一的对外动作是请 Magpie 去刷新它自己的服务商轮询。
- **生命周期有边界。** 服务跟踪加载它的 Magpie 宿主，宿主重启时平滑交接，没有宿主就退出；卸载或停用插件会关闭窗口并释放端口。
- **本地状态。** 设置与状态栏导出记录在 `~/.local/state/magpie-quota-hud`（`0700`）。Magpie 自己的配置只读 `~/.config/magpie`，不会被改写。

## 语言

界面跟随 **Magpie → 设置 → 语言**（`system` 按 Mac 的语言解析）：

| Magpie 语言 | 界面 |
| --- | --- |
| English | English |
| 简体中文 | 简体中文 |
| 繁體中文 | 繁體中文 |
| 日本語 | 日本語 |
| Deutsch | Deutsch |

悬浮窗、设置页、浏览器启动器和原生右键菜单使用同一语言。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 市场里搜不到 | 市场列表缓存最长 6 小时。重启 Magpie，或删掉 `~/.cache/magpie/plugin-market.json` 后重开插件页。 |
| 「控制凭证已失效」 | 服务重启过，重新加载插件页；悬浮窗会自己重连。 |
| 窗口跑到屏幕外 | 删除 `~/.local/state/magpie-quota-hud/float-window.json` 后重新打开。 |
| 3483 被占用 | 在 Magpie 的插件设置里把 `port` 改到空闲端口。 |
| 状态栏数字不更新 | 额度只和 Magpie 上次轮询一样新；点「刷新数据」或开启自动刷新。 |

## 开发

- 运行时：Bun（Magpie 插件宿主）；测试需要 Node.js ≥ 18。
- 测试：`TOKEN_HUD_SOURCE=/path/to/token-hud node --test test/*.test.mjs`，覆盖服务、状态、额度、状态栏与原生 helper。
- 安装本地插件包后重启：`scripts/restart-magpie.sh`（已软链为 `~/.local/bin/magpie-hud-restart`）会写入一个**一次性** LaunchAgent，退出 Magpie、停掉旧 helper、重开 Magpie 并在原先打开悬浮窗时自动恢复窗口。这里不能用 `launchctl submit`：launchd 会反复重跑提交的任务，导致 Magpie 循环重启。日志在 `~/Library/Logs/magpie-hud-restart.log`。
- 架构、威胁模型与审计记录：[docs/architecture.md](https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/docs/architecture.md)。

## 版本说明

- [更新日志](CHANGELOG.md) —— 按版本整理的用户可见变化。
- [Releases](https://github.com/biedongbin/magpie-quota-hud/releases) —— 当前版本与下载。

## 致谢

- [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) —— 我们的大肥鱼（Dafeiyu）桌宠素材上游。我们选用了该仓库 115 段官方透明动作中的 20 段 640×360 片段（WebM；对应 HEVC-alpha MOV 优先取自上游 [`assets-mov` release](https://github.com/PC2005-cloud/dsh-pet/releases/tag/assets-mov)，其余 5 段重编码并校验了 alpha 与帧数）。上游代码为 MIT；Q 版大肥鱼形象为 DeepSeek/大肥鱼二创，许可为 CC BY-NC-SA 4.0（署名、非商业性使用、相同方式共享）。逐片段映射、修订与许可说明见 [docs/pets/sources/dafeiyu.md](docs/pets/sources/dafeiyu.md) 与 [docs/pets/ATTRIBUTION.md](docs/pets/ATTRIBUTION.md)。独立桌宠项目见 [Bai-Cute/big-blue-fish-desktop-pet](https://github.com/Bai-Cute/big-blue-fish-desktop-pet)。
- [Magpie](https://usemagpie.ai) —— 服务商生态、本地网关与插件宿主。
- [Claude Code](https://claude.com/claude-code) —— 状态栏集成。
- [CCS](https://github.com/biedongbin/claude-code-session-manager) —— README 结构与演示视频思路。
- [Linux.do](https://linux.do) —— 社区讨论与项目分享。

## 许可证

MIT。第三方素材保留其各自的许可证与声明。
