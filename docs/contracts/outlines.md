# Contract: outlines while a screen loads

A screen that waits for its first read shows its own outline: the same containers in the same places, with grey blocks where words, pictures and buttons go. No screen shares a general one. The parts are in `app/src/components/outlines/parts.tsx`; the outlines sit beside them, one file per part of the app.

## Making one for a new screen

1. Draw it from the screen's own style objects (`export const styles` in the view, imported under another name), so a changed padding changes both. Use the number of rows that usually fits.
2. Real parts that do not wait stay real and work at once: the top bar, the tab bar, a switch, chips, a title that does not come from the data. Put the outline only where the data goes.
3. Show it while there is nothing to show: `loaded.status === 'loading' ? <PersonOutline /> : ...`. Kept copies already show first (`useData`), so do not add a rule for them.
4. Add the page to `registry.tsx`: under `OUTLINES`, with the name that is said and its outline, or under `NO_OUTLINE` with the reason. A page in neither fails `outlines.test.tsx`.
5. Add it to `OUTLINE_PAIRS` in `app/src/data/sim/boards/outlines.ts`, with the board of the loaded screen. That makes its two boards on `/preview`: the outline, where the screen lands after three seconds, and the screen loaded.
6. For a main screen, add the page to `MAIN` in `outline-layout.test.tsx`. It lays both out at 360 wide, at 100% and 200% text, every text on one line, and fails when a box they share on the first screen starts elsewhere across the page or has another size. A box that is as high as its data has to be named there, with the reason.

A page behind `SignInGate` gives it the same outline (`outline={...}`), so it goes on without a blink from the check of who is signed in to the page's own read.

## The parts

| Part | Stands for |
|---|---|
| `Outline` | Goes around everything. `name` is what is said ("your punch cards": "Loading your punch cards", later "Your punch cards loaded"). `style` is the screen's own container. `fill` takes the whole height, for a page with a bar at its foot. `hold` keeps its room from the first frame, for a part in the middle of a page. `over` lies over its parent. `quiet` is for a second outline on the same screen |
| `Page` | The `ScrollView` inside a `fill` outline: what does not fit is cut off |
| `Line` | Text. `variant` is the text's own, and gives the height at every text size. `width` in points grows with the text. `lines`, and `large` for how many from 150% text |
| `Block` | A picture, box or map: `width`, `height`, `radius` |
| `Round`, `Mark` | A person; a community, by its `communityMarkSize` |
| `CupRow`, `CupGrid` | `MiniPunchRow`; `PunchCups` |
| `Building`, `BuildingAt` | `CafeIcon`, at the same `width`; the same, standing on a street |
| `ButtonPlace`, `ChipPlace`, `IconPlace` | `Button` (`size`, `kind`); a status chip, or with `xp` one of XP; an icon by its size name |
| `FooterOutline` | The main button in a page's foot |
| `TogglePlace`, `InputPlace`, `RadioPlace` | In `account.tsx` and `forms.tsx`: `ToggleRow` with its real words; a text box; a radio button |

On an inner box (`surface-inner`) pass `on="inner"`, or a block does not show.

## What `Outline` does by itself

It shows after 300 ms (18.7), fades in and out over 120 ms, cuts with reduced motion, takes no taps, and is one thing to a screen reader. When the read fails, `ReadFailed` and `PartFailed` take over and nothing is said to have loaded. Do not add a spinner, a shimmer, an accent colour or a delay of your own.
