# Design

The design sheet (D64): the canvas "Caffe map directions", now titled "Commotion App Design", https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY. Snapshot: version `1797715639-3fa3`, taken 20 Dec 2026. The boards say Commotion, and board 1.5 shows where the build stands.

This snapshot holds work the owner has not approved yet. `BOARDS.md` marks each such board **proposed** (new) or **changed**; do not build those until `docs/DECISIONS.md` records the approval. They are: hangouts (page 21), submit a community and the organiser way in (12.15 to 12.21, 13.13), the wallet as a top-bar icon and the Hangouts tab (3.12, 3.13), the list button on the map, and the person page (7.12 to 7.32). One change is in every board: soft blue `#8FB8FF` replaces cyan `#74E4DF` for XP, the leaderboard and challenges, which the owner chose on 20 Dec 2026 (D97). The last fully approved snapshot is version `1797493176-86e6` of 17 Dec 2026, in git history before this commit.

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
| `prompts/` | Requests sent to Claude Design for the approved sheet. Older ones, for the old canvas, are in `archive/prompts-old-canvas/`. |

The boards need the Claude Design runtime to run, so they do not open in a plain browser; use the pictures. Boards that only explored other looks were left out.

The live sheet says Commotion since 20 Dec 2026; the boards in this folder are older and may say Caffe. The app says Commotion (D1). When the sheet changes, follow "The design sheet changes" in `CLAUDE.md`.

The canvas before this one, "Caffe app design", is in `archive/canvas-2026-12-15/`.
