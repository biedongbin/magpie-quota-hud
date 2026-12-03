<h1 align="center">Magpie 额度悬浮窗</h1>
<p align="center">让 AI 额度常驻眼前——在 macOS 桌面与 Claude Code 底部查看各个用量周期。</p>
<p align="center"><strong>0.7.0</strong> · macOS 悬浮窗 · Magpie 插件 · <a href="README.md">English</a></p>

[![Magpie 额度悬浮窗中文演示封面](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-zh-CN.jpg)](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-zh-CN.mp4)

**[观看 / 下载中文演示](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-zh-CN.mp4)** · [English demo](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-en.mp4)

视频展示 0.5.0；0.5.1 起替换操作会保留原 HUD 的非额度内容。额度数字只能和 Magpie 自己那次查询一样新。插件不会掩盖这一点：它显示读数时间，并标出旧读数。把 **自动刷新额度** 设为 5 分钟等间隔，插件就会替你请求 Magpie 查询服务商。

状态栏用 1.1 秒预算读取网关，与选中的原命令并行执行；网关不可达时回退到最近一次成功读取，而不是导出时的旧快照；插件服务每次轮询成功也会刷新这份缓存，因此成功刷新的读数不会被丢掉。演示使用隔离的虚构账号采集真实插件界面，再制作无声截图动效。中英文版本分别配有对应语言字幕，展示当前中文界面。[制作源文件与验证记录](https://github.com/biedongbin/magpie-quota-hud/blob/main/docs/video-source/README.md)。

Magpie 额度悬浮窗读取本机 Magpie 网关已经保存的额度，将其呈现在桌面悬浮窗与可选的 Claude Code 状态栏中。选择需要关注的账号、调整顺序，就能随时看到各个受支持周期的已用百分比。

**当前界面为简体中文。** 英文 README 提供英文使用说明，并保留实际界面中的中文按钮名称。

## 0.7.0 提供什么

| 功能 | 实际行为 |
| --- | --- |
| 五种悬浮样式 | 卡片、玻璃、紧凑、列表、数值（只显示 logo 与百分比）；保存样式与窗口位置。 |
| 悬浮窗右键菜单 | 打开 Magpie、刷新额度、退出。 |
| 透明度 | 背景 30%–100%、内容 10%–100% 两个滑块，实时生效并记住。 |
| 独立的账号选择 | 分别设置悬浮窗与 Claude Code 显示的账号及顺序。 |
| 集中设置 | 在 Magpie 插件页查看窗口实际运行状态、打开或关闭窗口、选择样式、设置读取间隔。修改后无需重启插件宿主。 |
| 原生 Magpie 面板 | 点击额度行，通过 `magpie panel` 切换 Magpie 自带的菜单栏面板。 |
| Claude Code 接入 | 追加额度、只替换可识别的原额度部分、创建额度状态栏，或恢复原配置。 |
| 识别账号启停状态 | 根据 Magpie 本机状态记录，过滤明确停用的服务商、密钥、登录账号及相关订阅插件。 |
| 明确的读数状态 | 旧读数、时间未知、读取失败与离线回退都有标记，并显示实际读取时间。 |
| 自动刷新服务商额度 | 最新读数超过设定时间（5、10、15、30 分钟或关闭）时，插件请求 Magpie 直接查询服务商，而不是长时间显示同一组数字。每分钟最多请求一次，正在刷新时不重复发起。 |

### 插件会动到什么

- **自己的本机服务**：页面访问 `127.0.0.1:3483`（可用插件的 `port` 选项改端口）；所有 `/api/*` 路由都要求一次性令牌，只有插件自己的页面（在 HTML 里）拿得到。`/health` 只回答应用名、版本与进程号，不含任何读数。
- **随 Magpie 停止**：服务跟踪启动过它的宿主进程；Magpie 退出或关闭/移除插件后，它会关闭悬浮窗、停止轮询并退出。插件列表暂时读不到时按未知处理，不会误停。
- **状态放在插件自己目录**：设置与 HUD 导出的记录保存在 `~/.local/state/magpie-quota-hud`（遵循 `XDG_STATE_HOME`），不占用 Magpie 的配置目录；旧版本会迁移一次。
- **不擅自创建东西**：不往「应用程序」目录写启动器；不点导出就不会写入 Claude Code，状态栏只读取 Magpie 已保存的读数。

百分比表示**已用**。按次数或金额提供上限的套餐使用 `已用量 ÷ 上限 × 100%` 换算。纯钱包余额、无限额、`Unknown` 占位行与 MCP 工具额度不计入模型额度周期。

## 安装

需要已安装并运行的本机 Magpie 及其 CLI。悬浮窗需要 **macOS** 和 **Xcode 命令行工具**，首次启动会编译原生窗口辅助程序。插件要求 **Node.js 18+**。

### 从本地目录安装

下载或克隆[本仓库](https://github.com/biedongbin/magpie-quota-hud)，然后**在插件目录内**运行：

```sh
magpie plugin add "$PWD"
```

也可以从克隆开始：

```sh
git clone https://github.com/biedongbin/magpie-quota-hud.git
cd magpie-quota-hud
magpie plugin add "$PWD"
```

### 通过 Magpie 的 GitHub 集成安装

Magpie CLI 支持 GitHub 仓库来源：

```sh
magpie plugin add github:biedongbin/magpie-quota-hud
```

此方式需要当前环境能够访问该仓库；本地目录安装适用于已经下载好的源码。

安装后保持 Magpie 运行，在侧边栏 **Plugins** 分组中打开 **额度悬浮窗 / Quota HUD** 进行设置；悬浮窗里右键可打开插件页、刷新额度或退出。

## 使用悬浮窗

在插件设置的 **悬浮窗** 区域打开或关闭窗口。通过 **显示样式** 切换布局，将 **读取额度间隔** 设为 30 秒、1 分钟、2 分钟或 5 分钟。选择账号并调整顺序后，点击 **保存显示选择**。勾选 **自动显示全部账号** 可自动纳入所有符合条件的账号；手动选择时可以自行控制顺序。

![同一组演示读数在悬浮样式中的效果](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/floating-styles.png)

> 图为前四种；「数值」样式只保留账号 logo 和百分比，窗口宽度随内容自适应；多个限额用不同颜色区分，不再显示窗口名称。

| 样式 | 展示方式 |
| --- | --- |
| **卡片** | 在账号卡片中并列展示各个额度周期。 |
| **玻璃** | 突出显示使用率最高的周期，其余周期排列在下方。 |
| **紧凑** | 以紧凑横排方式展示各个周期。 |
| **列表** | 每行展示一个额度周期。 |

拖动窗口可以移动位置，位置会自动记住。窗口没有标题栏：右键任意位置会弹出菜单——打开 Magpie（已打开时只切到前台，未打开时启动并进入插件页）、刷新额度、退出。双击数字/账号行刷新额度；双击账号 logo 打开 Magpie。点击额度行会切换 Magpie 原生菜单栏面板，开关语义与 `magpie panel` 相同。

## 在 Claude Code 状态栏显示额度

在 **Claude Code 状态栏** 区域勾选账号，用 **↑ / ↓** 调整顺序。本插件直接使用 Magpie 数据，无需安装其他 HUD 工具。

| 操作 | 配置变化 |
| --- | --- |
| **保存账号草稿** | 只保存账号选择与顺序，不修改 Claude Code 配置。 |
| **追加到现有状态栏** | 运行原命令，再将所选 Magpie 额度附在原输出之后。 |
| **替换原额度部分** | 继续运行原 HUD，保留模型、上下文、目录等输出。只替换可识别的额度片段，按账号显示进度条和重置倒计时；无法识别的第三方内容保持原样。 |
| **创建额度状态栏** | 尚未配置状态栏时，创建一个额度状态栏。 |
| **恢复原状态栏** | 无论此前使用追加还是覆盖，都恢复接入前的配置。 |

写入接入配置时，Magpie 网关必须可访问，所选账号的身份也必须仍然可用且唯一。设置、导出记录与备份都放在插件自己的目录 `~/.local/state/magpie-quota-hud`（设置了 `$XDG_STATE_HOME` 时用该目录），更新插件不会丢失。支持通过 `CLAUDE_CONFIG_DIR` 指定 Claude 配置目录。

在 Magpie 中停用的本机账号会从悬浮窗与两个账号选择列表中隐藏，导出的状态栏也会检查本机启停状态。重新启用无需重装插件。本机状态过滤不会推断远端 Magpie 实例所提供账号的启停状态。

## 读数时间与离线限制

常规轮询与 Claude Code 渲染读取 `/v1/magpie/quotas?kept=1` 返回的**网关已保存额度**，不会请求服务商。缩短读取间隔只会更频繁地检查 Magpie，并不保证服务商读数更新。需要主动刷新时，用右键菜单里的「刷新额度」。

- 原始 `readAt` 有效且距今不足 **15 分钟**时视为新读数。延后读取或明确标旧的额度显示为旧读数；时间缺失或位于未来时保持未知，读取失败也会明确显示。
- 网关不可访问时，悬浮窗可以保留本机缓存读数，并标记为旧读数或离线状态。
- Claude Code 状态栏可回退到写入接入配置时保存的快照，并显示 **离线 · 旧读数**。原始读数超过 **24 小时**，或无法确认读数年龄时，显示额度未知，不再展示百分比。
- 离线渲染不会更新导出快照。要取得当前网关读数，需要恢复与 Magpie 的连接。

## 设计与需求

插件的承诺、服务的安全与退出方式、状态存放位置、状态栏可以替换什么，都写在 [docs/architecture.md](https://github.com/biedongbin/magpie-quota-hud/blob/main/docs/architecture.md)。

## 开发与验证

在仓库目录执行：

```sh
npm test
npm run check
```

测试覆盖额度归一化与新旧判断、账号状态过滤、状态栏追加 / 覆盖 / 恢复、导出、本机服务和原生窗口管理。导出测试使用临时 Claude 配置目录。

可选地指定本地 TokenHUD 源码，使用其真实 worker 和渲染器进行兼容测试：

```sh
TOKEN_HUD_SOURCE=/path/to/token-hud npm test
```

开发时单独运行本机服务：

```sh
npm start -- --port 3478
```

预览打包内容，不发布包：

```sh
npm pack --dry-run
```

## 许可

[MIT](LICENSE)。服务商品牌素材说明见[素材声明](web/logos/NOTICE.md)，第三方素材保留各自的许可。
