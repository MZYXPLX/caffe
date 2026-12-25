# Design

The design sheet (D64): the canvas "Caffe map directions", now titled "Commotion App Design", https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY. Snapshot: version `1797729891-ea6c`, taken 21 Dec 2026. The boards say Commotion, and board 1.5 shows where the build stands.

This snapshot holds the changes of 19 and 20 Dec 2026, which are in Phase 1 by D98: hangouts (page 21), asking for a community and the organiser's way in (12.15 to 12.21, 13.13), the wallet as a top-bar icon and the Hangouts tab (3.12, 3.13), the list button on the map, the person page (7.12 to 7.32), and a trial of soft blue for cyan (D97), which the owner dropped on 21 Dec 2026: cyan `#74E4DF` is back for XP, the leaderboard and challenges, and its dimmed map label is `#61BDBA`. `BOARDS.md` marks those boards **proposed** (new) or **changed**. No milestone covers them yet, and the 18 questions on board 1.4 are defaults. The snapshot before 21 Dec was `1797715639-3fa3` (20 Dec) and before 19 Dec `1797493176-86e6` (17 Dec), both in git history.

| Path | What it is |
|---|---|
| `BOARDS.md` | Start here. Every board by number with its note and whether it is safe to build. Generated. |
| `images/<Name>.webp` | A picture of each board at real size. Look at this first. |
| `canvas/<Name>.dc.html` | The board itself: markup, copy, colours, sizes and states, readable as source. Many boards are thin wrappers that set a state on a larger one. |
| `canvas/Doc<Name>.dc.html`, `canvas/Intro<Page>.dc.html` | The note beside a screen and the introduction to a page, the same text as in `BOARDS.md`. |
| `canvas/canvas.json` | The canvas layout, as exported. |
| `source/cafes.js` | How the eight café icons and six paints are drawn (4.1, 4.2). |
| `source/gen.js` | How the streets and the map scenes are drawn (page 5). |
| `source/sheetdata.json`, `source/boards.mjs` | The notes as data, and the script that writes `BOARDS.md` and the spec's Screens section. |
| `logo/` | The logo: masters, print and social files, and the rules for using it (D137). |
| `prompts/` | Requests sent to Claude Design for the approved sheet. Older ones, for the old canvas, are in `archive/prompts-old-canvas/`. |
| `audit-2026-12-24.md` | A check of every board against the rules on 24 Dec 2026: 263 findings, most not fixed yet. A list of what to correct on the sheet, not a spec. |

The boards need the Claude Design runtime to run, so they do not open in a plain browser; use the pictures. Boards that only explored other looks were left out.

The live sheet says Commotion since 20 Dec 2026; the boards in this folder are older and may say Caffe. The app says Commotion (D1). When the sheet changes, follow "The design sheet changes" in `CLAUDE.md`.

The canvas before this one, "Caffe app design", is in `archive/canvas-2026-12-15/`.
