# Final visual and media review — 0.5.0

The two actual MP4s have been rendered, decoded, and visually checked. Review date: 2026-11-27, Asia/Taipei. No publication, Git operation, installation, paid service, or real account access was performed.

| Deliverable | Bytes | SHA-256 |
| --- | ---: | --- |
| [English MP4](../videos/magpie-quota-hud-en.mp4) | 536936 | `635fcde034d28ce6ba85346d5ac901a846ac848697f9889d043fc3e448632c4a` |
| [Chinese MP4](../videos/magpie-quota-hud-zh-CN.mp4) | 555763 | `f3cefb033a9995e3519e1268c9630604f29e26783a31ebeb1d4c935790a38e62` |
| [English cover](../videos/magpie-quota-hud-en.jpg) | 150448 | `b4978fe7537a870ff1c77445d96c061495f4e5d56479a817293f018fb9d55612` |
| [Chinese cover](../videos/magpie-quota-hud-zh-CN.jpg) | 159039 | `b89e4972563dc492688f1fd879a8153a80b39f47f4017fa931b91f2a680e833d` |

Both films: one video stream, H.264, yuv420p, BT.709, 1280 × 720, 30/1 fps, square pixels (SAR 1:1), DAR 16:9. Container and video stream start at 0.000000 and last 30.000000 seconds. There is no audio or subtitle stream; captions are burned into the video pixels. The MP4 top-level atom sequence is `ftyp`, `moov`, `free`, `mdat`, confirming faststart.

Both declared frame counts and ffprobe's full-read frame counts are 900. A separate strict full decode with `ffmpeg -xerror -i … -f null -` completed successfully for both files. [Machine metadata, input/output/font hashes, and exact tool versions](./verification.json) record the checks. The final source-only input-list extension in the verifier added capture evidence hashes; it did not change the composition or encoded media. Those additional source hashes were refreshed after the media verification pass.

The [English contact sheet](./contact-en.jpg) and [Chinese contact sheet](./contact-zh-CN.jpg) were generated from final encoded frames 0, 90, 203, 240, 334, 420, 525, 620, 684, 725, 780 and 899. These cover the first frame, poster, four layout states, both settings columns, chapter reveals, all three terminal modes, and ending. Each sheet was actually opened and reviewed, as were all six original PNGs and both final JPEG covers. Full-resolution encoded settings and a Chinese cover frame were additionally inspected for readability. Each poster is extracted from encoded frame 90 at 3.000 seconds.

Visual acceptance:

- Both language versions use correct, legible glyphs and contain no overflowing caption text. The renderer explicitly checks caption widths before rendering.
- Product readings and account labels remain actual screenshot pixels. The settings crops preserve the relevant controls and account order buttons. The terminal crop preserves all complete append, replace, and restore outputs.
- The four real layout images retain their aspect ratio. The compact layout's `Ollama Clo…` is native UI truncation, not a composition crop error.
- The short incoming-frame reveals are intentional; the outgoing image can remain briefly visible at the right edge during a reveal. They do not blend text layers.
- There are no blank, black, transparent or missing-image scenes. The ending stays on the complete status-line output and finishes with all chapter tracks filled.
- Fictional account emails use `.invalid`. No personal paths, user account IDs, credentials, desktop chrome, real balances or unrelated windows appear in the finished films. English captions accompany the actual Chinese product UI; a fully English-localized UI is not claimed.

The workflow inspected deterministic keyframes and complete encoded streams, rather than using a graphical movie player's real-time playback. Motion is limited to defined 12-frame reveals, chapter progress and a terminal reading indicator. The local MP4s are ready for README use; remote browser playback, continuous interaction recording and native host-window behavior were outside this verification scope.

Source and commands: [production guide](./README.md), [editable storyboard](./storyboard.json), [renderer and verifier](./render.py), [fixture capture source](./capture.mjs), [executed capture evidence](./assets/capture-evidence.json).
