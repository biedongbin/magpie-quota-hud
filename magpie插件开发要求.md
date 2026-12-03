# Magpie 插件开发要求与市场收录规范

> 适用对象：要给 Magpie 写插件、尤其是**页面插件（`magpie.page`）**并提交到
> [`magpie-community/plugins`](https://github.com/magpie-community/plugins) 市场的人。
>
> 这份文档把三处信息合在了一起：
> 1. 官方文档（<https://usemagpie.ai/docs/plugins>）；
> 2. 社区仓库的收录规则（README 的 Pages / The market 章节、`registry.json`、`scripts/*.mjs`）；
> 3. 2026-12 实际评审（PR [#1849](https://github.com/magpie-community/plugins/pull/1849)）逐条执行的检查项与退稿原因。
>
> 官方文档是“契约”，评审是“验收”。两者都满足才算完成。

---

## 0. 官方链接（先读这些）

| 内容 | 链接 |
|---|---|
| 插件总文档（provider / 页面 / 发布 / 测试 / host 协议） | <https://usemagpie.ai/docs/plugins> |
| 页面插件章节 | <https://usemagpie.ai/docs/plugins#pages> |
| 发布与上架 | <https://usemagpie.ai/docs/plugins#publish> |
| 测试 | <https://usemagpie.ai/docs/plugins#test> |
| 宿主协议 | <https://usemagpie.ai/docs/plugins#protocol> |
| 社区插件仓库 | <https://github.com/magpie-community/plugins> |
| 社区仓库 Pages 规则 | <https://github.com/magpie-community/plugins#pages> |
| 社区仓库市场规则 | <https://github.com/magpie-community/plugins#the-market> |
| 市场索引 | <https://github.com/magpie-community/plugins/blob/main/registry.json> |
| Magpie 页面运行时内部文档 | <https://github.com/yetone/magpie/blob/main/docs/subsystems/plugin-runtime.md> |
| OpenCode 插件（Magpie 直接运行） | <https://opencode.ai/docs/plugins/> |
| pi packages | <https://github.com/earendil-works/pi> |
| 官方示例：页面 + 本地服务 | <https://github.com/magpie-community/plugins/tree/main/packages/chat> |
| 官方示例：纯页面 | <https://github.com/magpie-community/plugins/tree/main/packages/page-usage> |
| Magpie 源码（页面服务实现） | <https://github.com/yetone/magpie/blob/main/internal/plugin/page.go> |
| Magpie 源码（插件宿主） | <https://github.com/yetone/magpie/blob/main/internal/plugin/host.go> |

> 经验：**评审会按上面 README 的 “Pages” 一节逐条对照**，尤其是
> “guards every route with a token only its own page gets, and checks `Host`”。

---

## 1. 插件形态与收录路径

### 1.1 形态

| 形态 | 入口 | 说明 |
|---|---|---|
| Provider 插件 | OpenCode v1 `export default async ({client}) => ({...})` | 登录、模型、用量、刷新、签到 |
| pi package | 注册 provider 的 pi 包 | 与 OpenCode 形态并存 |
| **页面插件** | `magpie.page` + 可选 `main` | 在 Magpie 窗口/`magpie web` 里多一个页面 |
| middleware | `magpie.middleware` | 改写入站请求 |
| hooks | `magpie.hooks` | 在 Bun 宿主里观察请求/回复 |
| tools | 工具集合 | 给所有 agent 用 |
| agent | `magpie.agent` | 接入 Magpie 没有内置适配的 agent |

本文重点：**页面插件**，以及“页面 + 本地服务”的混合形态。

### 1.2 两条收录路径

1. **进 `packages/<name>/`**：由社区仓库的 `dist` 分支打包分发，可以在 npm 之前收录。
2. **外部包（推荐独立仓库/独立 npm 包）**：`registry.json` 里加一条，**必须已经发布到 npm**
   （评审的 `on-npm` 检查会跑 `scripts/listed.mjs`；没发布会被打回）。

页面插件两种子形态：

- **纯页面**：`package.json` 不写 `main`，没有宿主服务；页面只能通过 `_magpie/bridge.js` 读 Magpie 的数据。
- **页面 + 本地服务**：写 `main`（OpenCode v1 的 `{id, server}`），`server()` 在 `127.0.0.1` 起一个服务，
  页面把自己的 frame 导航过去。**这种服务必须自己加令牌与 Host 校验**（见第 4 节）。

---

## 2. 最小模板：页面 + 本地服务

下面这个模板就是评审认可的形态（`packages/chat` 同款结构），可以直接复制改名。

### 2.1 目录

```
my-page-plugin/
├── package.json
├── index.js                 # 可选：有本地服务时才需要
├── page/
│   ├── index.html
│   ├── app.js
│   ├── style.css
│   └── icon.svg             # magpie.page.icon 指向这里
├── server/
│   ├── main.mjs             # 启动服务（可被 host 以子进程拉起）
│   ├── service.mjs          # HTTP 路由 + 令牌 + Host 校验
│   └── ...
└── test/                    # 页面脚本“只读声明、无网络”的测试
```

### 2.2 `package.json`

```json
{
  "name": "magpie-my-page",
  "version": "0.1.0",
  "description": "What it does in one line",
  "type": "module",
  "main": "./index.js",
  "files": ["index.js", "server", "page", "README.md", "LICENSE"],
  "keywords": ["magpie", "magpie-plugin", "magpie-page"],
  "license": "MIT",
  "repository": { "type": "git", "url": "git+https://github.com/you/magpie-my-page.git" },
  "magpie": {
    "icon": "https://raw.githubusercontent.com/you/magpie-my-page/main/page/icon.svg",
    "options": { "port": 3499 },
    "page": {
      "title": "My Page",
      "titles": { "zh": "我的页面" },
      "file": "page/index.html",
      "icon": "page/icon.svg",
      "service": { "port": 3499, "option": "port" }
    }
  }
}
```

要点：

- `magpie.page.file` 必须是插件目录内的 `.html`；`icon` 是**页面目录内**的图片路径（官方示例 `internal/gui/testdata/page-plugin` 用 `page/icon.svg`）。
- `magpie.page.service` 只在有本地服务时写：`{ "port": N, "option": "port" }`。
  - `port` 是默认端口；
  - `option` 指向 `magpie.options` 里的键，用户在 Magpie 的插件选项里改它即可改端口；
  - 官方支持 `{port, option}` 两个字段（见 `internal/plugin/page.go` 的 `service()`）。
- `magpie.options` 是**建议默认值**；用户实际值在 `~/.config/magpie/plugins.json` 的该条目 `options` 里。
- 纯页面插件不要写 `main`；写了 `main` 且导出 `server`，Magpie 才会为页面启动 Bun 宿主。
- **不要**把端口写死在页面 JS 里；页面要读 `magpie.options.get()`（见 3.2）。

### 2.3 `index.js`（OpenCode v1 形态）

```js
import { startBackground } from './server/background.mjs';

export default {
  id: 'my-page',
  server(_input, options = {}) {
    // options 是用户在 plugins.json 里给这个插件的 options（含 port）
    startBackground(options);
    return {};
  },
};
```

注意：

- **只导出 `default`**。OpenCode 1.x 会把每个导出都当插件，导出辅助函数会被拒绝。
- `server()` 必须**很快返回**：不要在里面对接长任务；把服务放到独立进程/后台（参考 `server/background.mjs`）。
- **命令宿主不要启动服务**：`magpie plugin update` 这类不提供页面的宿主会拿到一个随机端口。
  如果 `options.port` 与这个插件页面配置的端口不同，直接 `return {}`，否则会：
  - 起第二个服务、改写用户的启动器；
  - 在命令退出时关掉应用正在显示的窗口。
  （评审明确点过这一条，见 PR #1849。）

### 2.4 页面文件

`page/index.html`：

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>My Page</title>
  <link rel="stylesheet" href="style.css">
  <!-- 必须是这个相对路径，Magpie 会注入桥接脚本 -->
  <script src="_magpie/bridge.js"></script>
  <script defer src="app.js"></script>
</head>
<body>
  <main><h1>My Page</h1><p id="status">正在连接…</p></main>
</body>
</html>
```

`page/app.js`（页面在沙箱里，**不能联网**，只能走 bridge）：

```js
(async () => {
  await magpie.ready;

  // 情况 A：纯页面 —— 直接读 Magpie 的数据。
  // const s = await magpie.read('usage:summary', { period: 'today' });
  // document.getElementById('status').textContent = `${s.calls} calls`;

  // 情况 B：页面 + 本地服务 —— 把 frame 导航到服务。
  // 桌面端 magpie.service 为空，要自己定位 127.0.0.1:<port>；
  // magpie web 下 magpie.service 是 Magpie 代理后的绝对地址。
  // 纯页面插件请整段删除。
  const port = Number((await magpie.options.get())?.port) || 3499;
  location.replace(new URL('settings', magpie.service || `http://127.0.0.1:${port}/`).href);
})();
```

页面规则（硬性）：

- iframe 是 `sandbox allow-scripts`，CSP `connect-src 'none'`：**不能 `fetch`/XHR/WebSocket**，不能加载外部脚本。
- **不要内联脚本**（no inline scripts）。
- 只能用 `_magpie/bridge.js` 暴露的 API：

  | API | 说明 |
  |---|---|
  | `await magpie.ready` | 等窗口回答主题与上下文 |
  | `magpie.read(name, params)` | 读 `magpie.permissions` 声明过的数据 |
  | `magpie.options.get()` / `set(obj)` | 读写本插件选项；**最多每秒一次** |
  | `magpie.theme` / `magpie.theme.onTheme(fn)` | 主题；样式用 `--magpie-*` CSS 变量 |

- `magpie.permissions` 只声明真正读的项（已知：`usage:summary`、`usage:day`、`providers:list`；其他以文档为准），多声明会被拒。
- 页面的 `title`/`titles`/`icon` 都写在 `magpie.page`，图标放页面目录内。
- 页面如果要连自己的本地服务：**先读选项里的端口**，不要硬编码；`magpie web` 下用 `magpie.service`。

### 2.5 本地服务（有 `server` 时）

最小要求（评审逐条测）：

1. **只监听 `127.0.0.1`**，不要 `0.0.0.0`。
2. **每个 `/api/*` 和 `/control/*` 路由都要令牌**，GET/POST 都一样；无令牌/错令牌一律 **403**。
   - 令牌是每次进程启动随机生成的（如 32 字节 hex）；
   - **只**在引导 HTML（`/`、`/settings`、`/launcher`）里内联给“自己的 Host”；
   - 请求头用自定义头（如 `x-my-control`），不要用 cookie。
3. **Host 校验**：只接受 `127.0.0.1:<port>` / `localhost:<port>`（以及 Magpie 反向代理设置的 Host）。
   外来 Host（`evil.example`、`[::1]`、`0.0.0.0`、无端口、末尾点、缺失）不能拿到令牌。
4. **Origin 规则**：外来 Origin（`https://…`、`file://`、别的端口）一律拒绝；
   `Origin: null` 只有在**同时带正确令牌**时才放行（sandbox iframe 就是 `null`）。
5. **请求体**：只接受 `application/json`；`text/plain` 等返回 **415**；限制大小（如 128 KiB）。
6. `/health` 只回应用名、版本、进程号，**不含任何读数/令牌**。
7. 令牌不能出现在日志、`/health`、错误信息里；状态目录权限 `0700`。
8. 除 Magpie 的 `127.0.0.1:<magpie 端口>` 外不访问任何网络；不要遥测。

参考实现：`server/service.mjs`（令牌、Host、Origin、415、路由守卫）、`server/main.mjs`（单例、接管、生命周期）。

### 2.6 状态目录

- **不要**把插件状态写进 `~/.config/magpie`（那是 Magpie 的）。
- 用 XDG：`$XDG_STATE_HOME/<plugin>`，否则 `~/.local/state/<plugin>`；允许环境变量覆盖（如 `MYPLUGIN_STATE_DIR`）。
- 旧版本迁移：按文件“新者胜”复制，复制成功后再删旧目录；不要覆盖用户更新的文件。

### 2.7 生命周期（评审重点，容易连错几轮）

Magpie 的插件宿主会随“插件增删改、开关、选项变化、Bun 更新”而**重启**。要求：

1. **服务跟随宿主**：启动时把宿主 PID 传给服务；服务每隔几秒确认宿主还活着（同时比对进程启动时间，防 PID 复用）。宿主退出 → 关窗、退出。
2. **宿主交棒**：新宿主启动时如果发现同版本服务已占端口，必须用**页面令牌** `POST` 把新宿主 PID 交给运行中的服务，然后退出；
   服务维护“调用过我的宿主”集合，**全部宿主都不在**才退出。否则换宿主后页面会变成“服务尚未就绪”。
3. **命令宿主不启动服务**：见 2.3；判断依据是 `options.port` 与 `plugins.json` 里本插件的 `port`（无则默认）是否一致。
4. **只有打开窗口的服务才能关窗口**：打开时记录“窗口归属”（如 `float.owner` 写入服务地址），关窗前核对；否则命令宿主退出会误关应用窗口。
5. 收到 `SIGTERM`/`SIGINT` 要真正关闭窗口，而不只是释放端口。

### 2.8 端口

- 选一个**没有被已收录插件占用**的固定端口（评审会 grep `packages/*/package.json` 和
  `registry.json` 里外部条目的 `magpie.page.service`）。
  被点过名的占用：`3426, 3455, 3457, 3469, 3477, 3478, 3479, 3481, 3488, 3491, 3492, 3494, 3496, 3497, 3990, 18792, 43717`。
- `package.json` 的 `magpie.page.service.port`、`magpie.options.port`、服务默认端口、页面兜底端口**四处一致**。
- 端口被别的程序占用时：**明确报错**并提示用户改 `port` 选项，不要静默连到别人的服务，也不要偷偷改写 `plugins.json`。
- 支持 `option: "port"`，这样用户可以自己改；Magpie 的代理会跟着改。

### 2.9 启动器（macOS）

- 不要每次启动都自动创建 `~/Applications/xxx.app`；**必须由用户在页面里显式开启**。
- 启动器脚本里的端口来自当前服务地址；用户改端口后要能更新（或在下次启动时刷新）。

### 2.10 Windows / Linux / macOS 的路径

- **Magpie 的配置目录在所有系统都是**：便携版的数据目录，否则 `$XDG_CONFIG_HOME/magpie`，否则 `~/.config/magpie`。
  **没有 `%APPDATA%` 分支**（`internal/appdir/appdir.go` 的 `Config()`）。
- 读 `plugins.json`、`settings.json` 都必须走这个规则；`HOME` 缺失时用 `USERPROFILE`（Windows）。
- 插件**自己的**状态目录也建议统一用 XDG（`~/.local/state`），不要再引入 `%LOCALAPPDATA%` 之类的分支，减少评审疑问。
- 状态栏/外部脚本同样适用：不能一边修了 `paths.mjs`，另一边 `hud-fetch.mjs` 还在读 `%APPDATA%`。

---

## 3. 页面规范补充（评审会读代码）

1. **页面脚本只读声明的数据**：`magpie.permissions` 之外的 `magpie.read` 会被 Magpie 拒绝；测试要覆盖。
2. **页面脚本不联网**：CSP 已禁，但测试仍应断言没有 `fetch`/`XHR`/`WebSocket`/`import()` 外链。
3. **不要硬编码服务端口**：读 `magpie.options.get()`；`magpie web` 下用 `magpie.service`。
4. **不要自动改选项**：`magpie.options.set` 每次用户操作最多一次；不要在页面加载时循环写。
5. **主题**：用 `magpie.theme` + `--magpie-*` 变量，不要假设浅色。
6. **图标**：`magpie.page.icon` 指向页面目录内的图片；注册表 `icon` 用 https URL 或 `data:image/...`。
7. **页面必须有 README**（市场详情页会读）：说明它做什么、读什么、连什么、怎么卸载/恢复。

---

## 4. 市场收录（`registry.json`）

### 4.1 条目字段

```json
{
  "package": "magpie-quota-hud",
  "name": "Quota HUD",
  "kind": "page",
  "icon": "https://raw.githubusercontent.com/you/repo/main/page/icon.svg",
  "summary": {
    "en": "One or two sentences in English.",
    "zh": "一两句中文说明。"
  }
}
```

| 字段 | 必填 | 规则 |
|---|---|---|
| `package` | 是 | npm 包名；`scripts/registry.mjs` 用 npm 规则校验，长度 ≤ 214 |
| `name` | 是 | 展示名 |
| `kind` | 非 provider 必填 | `middleware` / `hooks` / `agent` / `tools` / `page` 之一；provider 条目**不写** `kind` |
| `icon` | 否 | https URL 或 `data:image/...`；不能是裸文件名（内置图标除外） |
| `summary` | 是 | 必须同时有 `en` 和 `zh`，都是非空字符串 |
| `providers` | provider 必填 | 签入的 provider id 数组 |
| `community` | 否 | 布尔 |
| `replaces` | 否 | 被替代的条目 |

### 4.2 外部包必须已在 npm

- `scripts/listed.mjs` 会对“新增/变更的外部条目”检查 npm 上是否已有 `latest`；
  条目里写了版本就检查该版本。
- 评审的 `on-npm` CI 检查失败会直接挡合并。
- 发布后确认：`npm view <pkg> version`、`npm view <pkg> dist-tags`、`gitHead` 在你仓库的 `main` 上。

### 4.3 条目排版

评审明确要求过：不要三行挤在一起。**与相邻条目风格一致，逐键一行，`summary.en` / `summary.zh` 各一行**：

```json
    {
      "package": "magpie-quota-hud",
      "name": "Quota HUD",
      "kind": "page",
      "icon": "https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/page/icon.svg",
      "summary": {
        "en": "Every account's quota windows at a glance, on the desktop and in Claude Code.",
        "zh": "一眼看到每个账号的额度周期，桌面悬浮窗与 Claude Code 状态栏都能用。"
      }
    },
```

- 条目放在 `registry.json` 顶层 `plugins` 数组末尾，`]` 前**不要留空行**。
- 改完跑：`bun scripts/check.mjs`（它会先校验 `registry.json`）和 `bun scripts/listed.mjs upstream/main`。

### 4.4 重复频道

- 同一“频道”（同一家厂商服务）已有条目时，新包必须在 PR、README、`summary.en/zh` 三处说明差异；
  说不清差异不会合并（见 README “One channel already listed”）。

### 4.5 PR 流程

1. Fork `magpie-community/plugins`。
2. 新分支，改 `registry.json`（外部包）或加 `packages/<name>/`。
3. 本地跑：
   ```sh
   bun scripts/check.mjs
   bun scripts/listed.mjs upstream/main
   ```
4. 提 PR，说明：做什么、怎么测、端口、是否读网络、是否需要 Magpie 版本。
5. 按评审意见改；每次改完重新跑上面两个脚本。
6. 评审通过后合并；`publish.yml` 会发 `dist` 分支和 npm。

---

## 5. 评审的评测方法（他们实际怎么测）

评审会**读发布后的 tarball**、在**沙箱 HOME** 里跑服务、用**假 Magpie 网关/假宿主**探测。
下面是可以本地复跑的同一套方法。

### 5.1 包内容

```sh
npm pack --silent
tar -tzf magpie-*.tgz | sort
tar -xzOf magpie-*.tgz package/package.json | jq '{version, main, files, dependencies, scripts}'
```

检查：

- 只包含运行所需文件（不要把测试、脚本、私钥、`.env` 打进去）；
- **没有 `dependencies`、没有 install/postinstall 脚本**（评审会看）；
- `version`、`main`、`magpie.page.service`、`magpie.options.port` 正确；
- `gitHead` 对应仓库 `main`（评审会 `npm view` 对比）。

### 5.2 沙箱 HOME + 假网关 + 假宿主

```sh
home=$(mktemp -d)
HOME="$home" MAGPIE_CONFIG_DIR="$home/.config/magpie" \
  MYPLUGIN_STATE_DIR="$home/state" MAGPIE_ADDR=127.0.0.1:1 \
  node server/main.mjs --background --host-pid <fake-host-pid>
```

- 假网关只需要回 `GET /v1/magpie/quotas?kept=1` 与 `POST /v1/magpie/quotas/refresh`；
- 假宿主用 `sleep 60` 之类的进程，验证“宿主死 → 服务 5 秒内退出”；
- 再验证“删 `plugins.json` → 服务仍在”“插件 off → 30 秒内退出”。

### 5.3 安全矩阵（51 项）

本仓库可直接跑（其他插件照抄结构改路由）：

```sh
node scripts/review-probes.mjs
```

覆盖：

- 14 个 `/api/*` 路由 × GET/POST，无令牌/错令牌 → 403；
- `/control/*` 错令牌 → 403；
- 8 种路径变形（`//api`、`%61pi`、`..`、`;` 等）不能命中；
- 6 种 Host（`evil.example`、`[::1]`、`0.0.0.0`、无端口、末尾点、缺失）拿不到令牌；
- 外来 Origin 403；`Origin: null` + 令牌才 200；
- `text/plain` → 415；
- `/health` 只回应用名、版本、pid。

### 5.4 生命周期计时

| 场景 | 期望 |
|---|---|
| `kill <宿主>` | ~5 秒内服务退出、窗口关闭 |
| 删除 `plugins.json` | **仍在运行**（`unknown`，不是“被移除”） |
| `plugins.json` 里 `off: true` | 30 秒巡检内退出 |
| 新宿主启动（旧宿主还在） | 服务不退出，交棒后继续服务 |
| 旧宿主退出、新宿主还在 | 服务仍活 |
| 命令宿主（随机端口） | 不启动第二个服务、不改启动器、不关窗口 |
| 自己关窗 | 只有打开窗口的那个服务能关 |

### 5.5 市场脚本

```sh
# 在 magpie-community/plugins 里
bun scripts/check.mjs
bun scripts/listed.mjs upstream/main
```

评审还会跑读取 `registry.json` 的测试（本次 7 个文件、47 项）：

```sh
HOME=$(mktemp -d) bun test scripts/check.test.mjs scripts/listed.test.mjs \
  scripts/changes.test.mjs scripts/bumped.test.mjs scripts/proc.test.mjs \
  scripts/tagged-kind.test.mjs scripts/skills.test.mjs
```

### 5.6 网络与图标

- 抓包/看代码：除 `127.0.0.1:<magpie 端口>` 与自己的服务端口外，不应有出站连接（下载依赖不算运行时）。
- 图标 URL：
  ```sh
  curl -sI https://raw.githubusercontent.com/you/repo/main/page/icon.svg | grep -i content-type
  # 期望 image/svg+xml
  ```

### 5.7 我们这轮跑出来的结果（参考）

- 安全矩阵：51 项全过；
- 生命周期：宿主被杀 **5s** 退出、删列表仍活、off **20s** 退出；
- 市场：`check.mjs` ✓、`listed.mjs` ✓（1 条外部条目）、47 tests 全过；
- 发布包：39 个文件、无依赖、无 install 脚本、`port` 两处 3483、图标 `image/svg+xml`；
- 全量测试：104/104。

---

## 6. 退稿原因清单（真实案例，逐条避免）

| 评审意见 | 根因 | 正确做法 |
|---|---|---|
| 只有 `/control/*` 有令牌，`/api/*` 裸奔 | 只给“写”路由加了令牌 | **每个** `/api/*`、`/control/*` 都校验令牌，GET/POST 一致 |
| 插件宿主退出后服务还在跑 | 服务 detached，没有宿主看门狗 | 传宿主 PID，5 秒巡检；宿主退出即关窗退出 |
| 每次启动都创建 `~/Applications/*.app` | 启动器默认创建 | 页面里显式开启，默认不建 |
| 状态写进 `~/.config/magpie` | 图省事 | 用 XDG 状态目录；迁移旧文件 |
| 端口 3477 与 chat 冲突 | 选端口没查已收录插件 | grep `packages/*/package.json` 与 registry 的外部条目；选空闲端口 + `option` |
| 固定端口 3479 又被 nowledge-mem 占用 | 同上，没查全 | 评审给了占用列表；选 **3483**（当时空闲）这类无人使用的端口 |
| Windows 上服务“自己停了” | 读 `%APPDATA%\magpie`，实际在 `~/.config/magpie` | 所有系统统一 `~/.config/magpie`（或 XDG/便携），无 `APPDATA` 分支 |
| 删 `plugins.json` 后服务退出 | 把“列表缺失”当成“插件被移除” | 缺失/不可读 = `unknown`，继续运行；只有读到列表且没有本插件才是移除 |
| 换宿主后页面“服务尚未就绪” | 服务只认启动它的宿主 | 新宿主用页面令牌 `POST` 交棒 PID；服务跟踪全部宿主 |
| `magpie plugin update` 会改启动器、关窗口 | 命令宿主拿到随机端口也启动了服务 | `server()` 比较 `options.port` 与配置端口，不同则不启动；窗口归属校验 |
| registry 条目三行挤在一起 | 手工排版随意 | 逐键一行、`summary.en/zh` 各一行、`]` 前无空行 |
| 页面硬编码 3477 | 没读选项 | `magpie.options.get()` 取端口；`magpie web` 用 `magpie.service` |
| 页面缺图标 | 只给了插件图标 | `magpie.page.icon` 指向页面目录内图片 |
| `0.0.0-stage` 占位版本 | 发过测试版没清理 | 发正式版后用 `npm deprecate` 标记占位版本 |
| 页面读未声明的数据/联网 | 直接 `fetch` 或读权限外数据 | 只走 bridge、只读 `magpie.permissions` 声明的项 |

---

## 7. 提交前 checklist

### 包与代码

- [ ] `package.json`：`name/version/description/license/repository/keywords` 完整
- [ ] 页面：`magpie.page.{title,file,icon,service?}` 正确；`icon` 在页面目录内
- [ ] 端口：四处一致；grep 过已收录插件；没有硬编码在页面 JS
- [ ] `files` 只含运行所需；`npm pack` 后检查一遍
- [ ] 无 `dependencies`、无 install 脚本、无密钥/测试/脚本打进包
- [ ] `main` 只导出 `default`；`server()` 快速返回；命令宿主不启动服务

### 安全

- [ ] 只监听 `127.0.0.1`
- [ ] 所有 `/api/*`、`/control/*` 都要令牌；无/错令牌 403
- [ ] Host 校验；外来 Host 拿不到令牌
- [ ] Origin：外来拒绝；`null` 仅在带令牌时放行
- [ ] 非 JSON → 415；请求体限流
- [ ] `/health` 不含读数/令牌；日志不含令牌
- [ ] 除 Magpie 环回外无出站请求
- [ ] 状态目录 0700，放 XDG，不放 Magpie 配置

### 生命周期

- [ ] 宿主被杀 → 5 秒内退出并关窗
- [ ] 新宿主交棒后服务不中断
- [ ] 删 `plugins.json` 仍运行（unknown）
- [ ] 插件 off → 30 秒内退出
- [ ] 只有打开窗口的服务能关窗
- [ ] 启动器 opt-in

### 市场

- [ ] 已发布 npm，`latest` 正确，`gitHead` 在 `main`
- [ ] `registry.json` 条目字段完整、`summary.en/zh`、排版逐键一行
- [ ] `bun scripts/check.mjs` 通过
- [ ] `bun scripts/listed.mjs upstream/main` 通过
- [ ] 图标 URL 返回 `image/svg+xml`
- [ ] PR 说明：做什么、端口、网络、测试方法、与同频道条目的差异

---

## 8. 附录

### 8.1 常用命令

```sh
# 本地打包
npm pack --silent

# 本地安装（路径形态；打包产物解压后指向该目录）
magpie plugin add "$HOME/.local/share/my-plugin/0.1.0"

# 查看插件
magpie plugin list
magpie plugin options my-plugin '{"port": 3499}'

# 测试
npm test
node scripts/review-probes.mjs

# 市场检查（在 magpie-community/plugins）
bun scripts/check.mjs
bun scripts/listed.mjs upstream/main
```

### 8.2 `registry.json` 条目（完整示例）

```json
    {
      "package": "magpie-quota-hud",
      "name": "Quota HUD",
      "kind": "page",
      "icon": "https://raw.githubusercontent.com/biedongbin/magpie-quota-hud/main/page/icon.svg",
      "summary": {
        "en": "Every Magpie account's quota windows at a glance, on the desktop and in Claude Code. A floating macOS panel in four styles, plus the same percentages in Claude Code's status line: append, replace only the quota part, or restore the original. Disabled accounts are filtered, old readings are marked, and Magpie is asked to refresh when a reading falls behind.",
        "zh": "一眼看到每个 Magpie 账号的额度周期：macOS 悬浮窗支持卡片、玻璃、紧凑、列表、数值五种样式，也能把同样的已用百分比放进 Claude Code 状态栏——追加、只替换额度部分，或恢复原样。自动过滤已停用账号、标记旧读数，并在读数落后时请求 Magpie 刷新。"
      }
    },
```

### 8.3 最小安全路由骨架

```js
import crypto from 'node:crypto';
import { createServer } from 'node:http';

const token = crypto.randomBytes(32).toString('hex');   // 每进程一次
const same = (a, b) => typeof a === 'string' && typeof b === 'string'
  && Buffer.byteLength(a) === Buffer.byteLength(b)
  && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

function guard(req, port) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) throw [403, 'Host'];
  const origin = req.headers.origin;
  if (origin && origin !== 'null') throw [403, 'Origin'];     // null 只有带令牌才放行
  if (!same(req.headers['x-my-control'], token)) throw [403, 'token'];
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/health') {
    return send(res, 200, { application: 'my-page', version: '0.1.0', servicePid: process.pid });
  }
  if (url.pathname === '/' || url.pathname === '/settings') {
    // 引导 HTML：只有自己的 Host 才内联 token；外来的 Host 不内联。
    const host = String(req.headers.host || '').toLowerCase();
    const own = host === `127.0.0.1:${server.address().port}`;
    return send(res, 200, `<!doctype html><meta name="my-control" content="${own ? token : ''}">`,
      'text/html; charset=utf-8');
  }
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/control/')) {
    try { guard(req, server.address().port); }
    catch ([status, why]) { return send(res, status, { error: why }); }
    if (req.method === 'POST' && req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return send(res, 415, { error: 'JSON only' });
    }
    // ... 业务路由
    return send(res, 404, { error: 'not found' });
  }
  send(res, 404, { error: 'not found' });
});

server.listen(0, '127.0.0.1');   // 只监听环回
```

要点：

- `Host` 比较要用 `127.0.0.1:<port>` 与 `localhost:<port>` 两种；Magpie 反向代理会设置 Host 为服务自己的地址。
- 引导 HTML 的 token 只能给“自己的 Host”；`/health` 永远不带 token。
- 令牌比较用 `timingSafeEqual`，长度不同直接拒绝。
- `Origin: null` 只允许“带令牌”的请求（sandbox iframe）。
- POST 非 JSON 一律 415。

## 9. 版本与兼容

- 页面服务（`magpie.page.service`）需要 Magpie 支持 `{port, option}` 的版本
  （`internal/plugin/page.go` 的 `service()`；实测 0.1.4696 可用）。
- 页面 + 宿主：Magpie 在页面 HTML 被请求时启动宿主（`pageHost`/`Warm`，最多等 7 秒）；
  服务要尽快可用，页面最好在导航前留一点重试/等待时间。
- 升级时：服务要能“接管”旧版本（`/health` 探测 + `/api/shutdown` 或 `SIGTERM` + 等端口释放），
  不能出现旧服务占着端口、新版本起不来的情况。

---

*最后更新：2026-12-03。若官方文档更新，以官方为准；本文中“评审实际执行”的部分来自 PR #1849 的评审记录。*
