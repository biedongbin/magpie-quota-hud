# Changelog

User-facing changes, newest first. The plugin follows Magpie’s own release cadence; npm versions are independent.

## 0.13.0

- Final audit release for the desk-pet update. Six characters run real transparent animation clips (123 action triggers, 66 distinct clips, 57 aliases): the fox library was rebuilt in 1080p, the other libraries were re-cut from their sources, and the character tables, durations and source notes were checked against the manifest.
- Desk-pet interactions are included: click to advance the action rotation, drag to pick up and drop back onto the HUD, right-click for the native character/quiet/random/hide menu, plus a curious peek when quota readings refresh. Settings show the desk pet in its own card.
- The pet plays all eligible actions as a continuous shuffled rotation (idle only after a complete round); aliases that merely replay the idle clip are excluded so the rotation never appears to snap back to the first action. Clicking advances the same rotation. Dafeiyu's 10-second clips play in full.
- Documentation audit: requirements are now an implementation-status document, the research note is marked historical, attribution totals/status are aligned, the settings screenshot is refreshed, and the package also contains the requirements/research notes. The local-install helper uses a one-shot LaunchAgent (no restart loop).

## 0.12.2

- The pet now rotates continuously through its actions. Each round is a shuffled bag of the eligible action keys (movement, peek/hide, sleep, signatures and aliases); when an action ends, the next action in the round starts immediately. It rests on idle only after the whole round is finished (or at startup / after refresh or drag interrupts), so every action no longer falls back to idle in between.
- Aliases that simply replay the idle clip (Reginald's `spin`/`dance`, Dafeiyu's `hide`, ...) are left out of the rotation: in the middle of a round they looked like the pet snapping back to the first action. They remain valid manifest triggers, but the automatic rotation, click rotation and “Random trick” only choose actions with their own visual clip.
- Clicking the character advances the same rotation and the chain continues from the clicked action. Idle rests are shorter: normal 1.6–4s, playful 0.9–2.4s, quiet 8–16s. The right-click “Random trick” still selects a random eligible action, and quota-refresh peeks stay separate from the rotation.
- Dafeiyu's 10-second actions play in full (the 0.12.1 behavior is preserved), both automatically and after a click.
- The local-install helper `scripts/restart-magpie.sh` now uses a one-shot LaunchAgent instead of `launchctl submit`; the submitted job was re-run by launchd every 10 seconds, causing repeated Magpie restarts. The worker also reopens Magpie if it is interrupted after quitting it.

## 0.12.1

- Click reactions now play their clip to the end instead of being cut off at 3.2 seconds. Dafeiyu's 10-second signature clips (bubbles, eat, whale, wave, stretch, yawn, bow) are fully visible before returning to idle; the refresh-peek and drag-landing reactions keep their short caps.
- The settings page now shows the desk-pet options in their own “桌宠” card in the right column instead of burying them inside the “悬浮窗” card. Control ids and persistence are unchanged.

## 0.12.0

- The desk pet now responds to the pointer. Clicking the character plays a character-specific stationary performance; dragging picks the pet up and, on release, lands it back above the HUD; right-click opens a native menu with switch character, quiet mode / normal activity, random trick and hide pet. Menu actions persist through the normal pet settings and the helper adopts them within its 1-second config poll.
- Only the character band of the 16:9 pet canvas accepts clicks; the transparent margins stay click-through, and the pet panel still refuses keyboard focus. A 30 Hz hit test controls `ignoresMouseEvents`; the helper waits for the real mouse-up before starting the landing animation, and ignores window motion messages while held.
- Quota updates now reach the pet: after a manual refresh or a changed quota reading, the HUD tells the helper and an idle pet (not in quiet mode or reduced motion) peeks curiously for a few seconds, with a 25-second cooldown.
- Adds hit-test geometry assertions to the native probe. No manifest, character media, settings-schema or other character changes.

## 0.11.1

- Reginald Fox is rebuilt from a 1080p remastered *Out-Foxed* source. The six old low-resolution film clips are replaced by seven sharp 1280×720 transparent clips: `idle`, `tea`, `walk`, `wave`, `run`, `sit` and `monocle`. `walk` now has its own clip (a standing cup gesture; the native window supplies the walking motion); the other triggers keep their existing names.
- The new clips use Vision foreground-instance masks, with the cup/saucer and monocle kept in the close-up, the table and chair removed in the sitting shot, and the idle loop retimed to remove a duplicated seam frame. Frames where the matte merged the fox with Droopy could not be repaired cleanly, so `run` keeps only its clean 41-frame prefix. `monocle` is a 26-frame 1080p near shot (half-body source framing) with real hand movement instead of the old static full-body take.
- Totals are now 123 action triggers backed by 66 distinct clips (Reginald: 18 triggers / 7 clips / 11 aliases). Other characters, settings, the native helper and the other five asset sets are unchanged.

## 0.11.0

- The desk pet is rebuilt around real animation clips instead of SVG layers. Six characters are available — 大肥鱼 (Dafeiyu), Tom, 兔八哥 (Bugs Bunny), 德鲁比 (Droopy), 大表哥 (Muscles Mouse) and 雷金纳德狐 (Reginald Fox) — each with 18–24 action triggers (123 trigger keys total, backed by 65 distinct animated clips): walking, running, jumping/leaping out of the window, falling, landing, peeking from the top or side, hiding behind the HUD, sleeping, waving, spinning, dancing and three character signature actions. Triggers that reuse a clean clip plus native window motion are marked as aliases in the manifest; the attribution file lists the exact counts.
- The pet window plays HEVC-with-alpha MOV inside WKWebView and VP9-alpha WebM in browsers, with real window occlusion: peek/hide put the pet's own panel below the HUD and bring it back above when it emerges. Walking/running, jump/leap arcs, fall and landing are continuous window paths driven by the native helper; nothing teleports.
- Pet settings in the settings page: show/hide, six characters, size (小/中/大), activity (安静 / 正常 / 活泼) and whether the pet may leave the floating window's area. The chosen character is handed to the pet page before its first frame. Pet size follows the HUD width (`clamp(width × 0.28, 56, 120)` times the size preset) and re-anchors when the HUD moves, resizes or changes style.
- The plugin service now also serves `/pets/*` (manifest and transparent clips, with HTTP Range) for the pet page, and validates/stores the new pet settings. The old five-character SVG pet is removed.
- Final asset pass: each trigger now plays its full clip (so the action inside the official 10-second Dafeiyu clips is actually seen), Dafeiyu's jump uses a clean official hop, Tom's clips are trimmed to remove empty/cropped/zoom frames, four idle loops use seamless round-trip edits, and the Reginald monocle line artifact is trimmed out.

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
