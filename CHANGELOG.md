# Changelog

User-facing changes, newest first. The plugin follows Magpie’s own release cadence; npm versions are independent.

## 0.10.12

- A desk pet lives in its own transparent window beside the floating HUD. It scales with the panel, has five characters (大肥鱼 / 大表哥 / 悟空 / 埼玉 / 五条悟), and cycles through 14 actions: idle, hop, dash left/right, peek top/bottom/head/tail, hide behind the panel, spin, sleep, wave, dance and flip.
- The pet window can sit outside the HUD or behind it, so only a head or tail shows. Enable it and pick a character under **桌宠** in settings; the choice is saved.

## 0.10.11

- npm metadata now leads with “OpenCode quota HUD” and adds compound OpenCode keywords, to rank for “quota”/“hud” in Magpie’s npm search (which reads only the first 30 npm results). The registry entry is unchanged.

## 0.10.10

- npm metadata now lists OpenCode keywords and mentions OpenCode in the description, so the package can also appear in Magpie’s “On npm” search results. The community `registry.json` entry is unchanged, and the plugin is still a Magpie page plugin.

## 0.10.9

- Re-applying Replace no longer reports “HUD 名称或文件已被占用” after the wrapper was updated by a new release: while Claude still runs our wrapper, it may be rewritten.
- Replace keeps the model / directory / `ctx` header even when the previous status command timed out or printed only quota lines.
- The plugin’s landing page no longer waits forever for Magpie’s bridge: after a short timeout it opens the settings page on the default port, and offers a manual link if the redirect is blocked.
- An “About this machine” card in settings shows the plugin version, service port and pid, Magpie gateway, install and state paths, runtime, system, language and status-line mode, with a copy-diagnostics button.
- Replace recognises 本周/本月 fields and HUD warnings (“来源账号已变化”, “重新写入 HUD”), which otherwise survived next to the replaced quotas.
- Replace recognises quota fields generically (5h/7d, 小时/周/月/日, week/month/day, bars and percentages, unmeasured 5*/本(…)* windows) instead of matching one HUD product; unknown text is left untouched and our rows are appended beside it.

## 0.10.8

- The settings header’s Star button stars the repository with a local `gh` CLI first, and only opens GitHub in the browser when `gh` is missing or not signed in.
- The Star button is hollow (☆) until the star succeeds, and its result appears beside the button instead of lower in the form.
- Replace mode removes whole lines of another HUD's quota display (`5*`, `本(7d17h)*`, `codex 需登录`), not only the spans it can measure, so no second set of quotas remains.

## 0.10.7

- Follow the Mac’s preferred language when Magpie is set to `system` (reads `AppleLanguages`, not `$LANG`), so a Chinese Mac no longer gets an English window.
- List layout: period labels no longer wrap or touch the progress bar.

## 0.10.6

- The floating window, settings page, launcher and native context menu follow Magpie’s language: English, 简体中文, 繁體中文, 日本語, Deutsch.
- Five layouts documented with fresh screenshots and a new 21-second demo (English and Chinese).
- README rewritten: install, gestures, status line, privacy, troubleshooting.

## 0.10.5

- Double-click a row to refresh quotas; double-click a provider logo to open Magpie.
- “Open Magpie” in the context menu brings a running Magpie forward, or starts it on this plugin’s page.
- The window can no longer be resized by its edges (content-sized, no scrollbars).

## 0.10.4

- Numbers layout: colours stay stable per window (5h blue, week purple, month orange, day green) instead of following column order.
- Background and content opacity sliders update the floating window live.
- Right-click menu: open the plugin page, refresh, quit.

## 0.10.2

- Fifth “numbers” layout: logo + percentages only, adaptive width.
- Style picker turned into radio cards; separate background/content opacity.

## 0.8.0 – 0.9.0

- Status-line modes: append, replace only the quota section, create, restore.
- Account filtering for disabled providers, keys, logins and subscription plugins.
- Honest reading states and automatic vendor refresh.

## 0.2.0 – 0.7.0

- Floating window with card, glass, compact and list layouts.
- Per-list account selection and ordering; Magpie settings page.
- Loopback service with per-process token, host-bound lifetime, saved state.
