# Design

The approved design sheet (D64): the canvas "Caffe map directions", https://claude.ai/artifact/PpXCR7DbrSm1WXsY5hvLEY. Snapshot: version `1797493176-86e6`, taken 17 Dec 2026, with the owner's answers (D71) drawn in.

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
