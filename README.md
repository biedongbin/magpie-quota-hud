<h1 align="center">Magpie Quota HUD</h1>
<p align="center">Keep your AI quota windows visible on macOS — on your desktop and in Claude Code.</p>
<p align="center"><strong>0.7.0</strong> · macOS floating window · Magpie plugin · <a href="README.zh-CN.md">简体中文</a></p>

[![Magpie Quota HUD demo poster](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-en.jpg)](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-en.mp4)

**[Watch / download the English demo](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-en.mp4)** · [中文演示](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/videos/magpie-quota-hud-zh-CN.mp4)

The videos show version 0.5.0; since 0.5.1, replacement preserves non-quota HUD output. Quota numbers are only as new as Magpie’s own vendor poll. The plugin never hides that: it shows when a reading was taken and marks old ones. Set **自动刷新额度** (automatic refresh) to have it ask Magpie to poll on your behalf.

The status line reads the gateway with a 1.1-second budget, runs alongside the original command, and falls back to its most recent successful read — not the export-time snapshot — when the gateway is unreachable. The plugin service republishes that last-good read on every poll, so a successful refresh is never forgotten. The silent demos animate actual plugin screenshots captured with isolated fictional accounts. English and Chinese captions explain the current Chinese UI. [Video sources and verification](https://github.com/biedongbin/magpie-quota-hud/blob/main/docs/video-source/README.md).

Magpie Quota HUD turns the quota readings already held by your local Magpie gateway into a floating overview and an optional Claude Code status line. Choose the accounts you want, arrange their order, and keep every supported usage window in view.

**The current interface is in Simplified Chinese.** This English guide includes the Chinese labels you will see in the app.

## What you get in 0.7.0

| Feature | Behavior |
| --- | --- |
| Four floating layouts | Card, glass, compact, and list, with a saved layout and window position. |
| Separate account selections | Choose and order accounts independently for the floating window and Claude Code. |
| Central settings | Open/close the window, see its actual running state, choose a layout, set the reading interval, and create the optional applications-folder launcher from Magpie’s plugin page. Changes apply without restarting the plugin host. |
| Native Magpie panel | Click a quota row to toggle Magpie’s own menu-bar panel through `magpie panel`. |
| Claude Code integration | Append quotas, replace recognizable quota sections while preserving other HUD content, create a status line, or restore the original configuration. |
| Account status awareness | Explicitly disabled local providers, keys, logins, and associated subscription plugins are filtered using Magpie’s local status records. |
| Honest reading status | Old readings, unknown timestamps, failed reads, and offline fallbacks remain visibly identified and dated. |
| Automatic vendor refresh | When the newest reading is older than the chosen interval (5, 10, 15 or 30 minutes, or off), the plugin asks Magpie to query the vendors instead of showing the same numbers for hours. At most one request a minute, and none while another refresh is running. |

### What the plugin asks of your computer

- **Its own loopback service.** The page talks to `127.0.0.1:3479` (the plugin's `port` option moves it); every `/api/*` route needs a per-process token, which only the plugin's own pages receive (in their HTML). `/health` answers the application name, version and service pid — never a reading.
- **It stops when you stop it.** The service checks Magpie's plugin list; switched off or removed in Magpie, it closes the floating window, stops its timers, closes the port, and exits. A list that cannot be read stops it after ten minutes, so a removed plugin cannot keep polling vendors either.
- **State lives in the plugin.** Settings and the HUD export record are kept in the plugin's own directory (`.state/`), not in Magpie's config folder. An upgrade from 0.6.x moves the old folder once.
- **Nothing is created unasked.** The `Magpie 额度悬浮窗` launcher in your Applications folder is opt-in, from the plugin page; the plugin never writes to Claude Code without the export button, and the status line only reads Magpie's kept readings.

Usage percentages mean **used**, not remaining. For capped request counts or monetary allowances, the plugin calculates `used amount / limit × 100%`. Wallet-only balances, unlimited allowances, `Unknown` placeholders, and MCP tool quotas are excluded from model quota windows.

## Install

You need a running local Magpie installation and its CLI. The floating window requires **macOS** and **Xcode Command Line Tools**: the native helper is compiled on first launch. The package requires **Node.js 18+**.

### From a local checkout

Download or clone [this repository](https://github.com/biedongbin/magpie-quota-hud), then run the following **inside the plugin directory**:

```sh
magpie plugin add "$PWD"
```

You can also start from a clone:

```sh
git clone https://github.com/biedongbin/magpie-quota-hud.git
cd magpie-quota-hud
magpie plugin add "$PWD"
```

### Through Magpie’s GitHub integration

Magpie’s CLI supports a GitHub repository source:

```sh
magpie plugin add github:biedongbin/magpie-quota-hud
```

This requires access to the repository from your environment. Use the local-directory installation when you already have the source.

After installation, keep Magpie running. Open **额度悬浮窗 / Quota HUD** in the sidebar’s **Plugins** group to configure the plugin, including the optional **Magpie 额度悬浮窗** launcher in your Applications folder (created only when you ask for it).

## Use the floating window

In the plugin settings, use **悬浮窗** (Floating window) to open or close the panel. Choose **显示样式** (Layout), set **读取额度间隔** (Reading interval) to 30 seconds, 1 minute, 2 minutes, or 5 minutes, then choose accounts and save with **保存显示选择**. **自动显示全部账号** automatically includes all eligible accounts; manual selection lets you control the order.

![The same sample readings in all four floating layouts](https://github.com/biedongbin/magpie-quota-hud/raw/main/docs/floating-styles.png)

| Layout | Presentation |
| --- | --- |
| **卡片 · Card** | Quota windows side by side in each account card. |
| **玻璃 · Glass** | Emphasizes the most-used window, with the other windows below. |
| **紧凑 · Compact** | A compact horizontal presentation of quota windows. |
| **列表 · List** | One quota window per row. |

Drag the panel to move it; its position is remembered. Reveal the toolbar when needed; it hides five seconds after the pointer leaves. **⚙** opens the plugin settings. **⟳** explicitly asks Magpie to refresh provider quotas. Clicking a quota row toggles Magpie’s native menu-bar panel, using the same open/close behavior as `magpie panel`.

## Add quotas to Claude Code

In **Claude Code 状态栏** (Claude Code status line), select accounts and use **↑ / ↓** to arrange them. This integration uses Magpie directly and does not require another HUD tool.

| Action in the interface | What changes |
| --- | --- |
| **保存账号草稿 · Save account draft** | Saves the selection and order only. Claude Code’s configuration is unchanged. |
| **追加到现有状态栏 · Append to existing status line** | Runs the original command and adds the selected Magpie quotas after its output. |
| **替换原额度部分 · Replace quota section** | Runs the original HUD and preserves model, context, directory and other output. Replaces only recognizable measured quota segments with per-account progress bars and reset countdowns. Unrecognized third-party content is preserved. |
| **创建额度状态栏 · Create quota status line** | Creates a quota status line when none is configured. |
| **恢复原状态栏 · Restore original status line** | Restores the configuration from before integration, whether you used append or replace. |

Writing an integration requires the Magpie gateway to be reachable and the selected account identities to remain available and unique. State (settings, the export record and backups) lives in the plugin’s own directory, `~/.local/state/magpie-quota-hud` (`$XDG_STATE_HOME` when set), so updating the plugin does not lose it. The Claude configuration directory override, `CLAUDE_CONFIG_DIR`, is supported.

Accounts disabled in Magpie disappear from the floating window and both account pickers. Exported status-line output also checks local account status. Re-enabling an account does not require reinstalling the plugin. Local status filtering does not infer the status of accounts supplied by a remote Magpie instance.

## Reading freshness and offline behavior

Regular polling and Claude Code rendering read **gateway-kept quotas** at `/v1/magpie/quotas?kept=1`. These reads do not query providers. A shorter reading interval makes the display check Magpie more often; it does not guarantee newer provider data. Use **⟳** for an explicit provider refresh.

- A valid original `readAt` is fresh for less than **15 minutes**. Deferred or explicitly old readings are marked old; missing or future timestamps remain unknown. Read failures are shown as failures.
- The floating window can retain local readings when the gateway is unreachable and labels them as old/offline.
- The Claude Code status line can fall back to the snapshot saved when the integration was written. It labels that snapshot **离线 · 旧读数** (Offline · Old reading). Once the original reading is over **24 hours** old, or its age cannot be established, it shows unknown quota instead of a percentage.
- An offline render does not refresh the exported snapshot. Recovering access to Magpie is necessary to obtain current gateway readings.

## Design and requirements

What the plugin promises, how the service is secured and torn down, where state lives, and what the status line may replace: [docs/architecture.md](https://github.com/biedongbin/magpie-quota-hud/blob/main/docs/architecture.md).

## Development and verification

Run from the repository directory:

```sh
npm test
npm run check
```

The tests cover quota normalization and freshness, account status filtering, status-line append/replace/restore behavior, exports, the service, and native-window management. Export tests use temporary Claude configuration directories.

An optional compatibility check can use a local TokenHUD source tree’s real worker and renderer:

```sh
TOKEN_HUD_SOURCE=/path/to/token-hud npm test
```

To run the local service separately during development:

```sh
npm start -- --port 3478
```

To inspect the package contents without publishing:

```sh
npm pack --dry-run
```

## License

[MIT](LICENSE). Provider logo notices are in [the asset notice](web/logos/NOTICE.md); third-party assets retain their respective licenses.
