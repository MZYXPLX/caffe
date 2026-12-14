# Design

## canvas/

A snapshot of the "Caffe app design" canvas from Claude Design (https://claude.ai/artifact/B4hXrP5aoYevBfoXSZATru). It is the source of truth for how every screen looks.

- **Snapshot:** canvas version `1797283057-feec`, taken 15 Dec 2026.
- **`canvas.json`:** lists every board with its title, page (customer, staff, system, map) and size. Start here to find a screen. For example, "9a Leaderboard: people" is `Club.dc.html`.
- **`*.dc.html` boards:** Claude Design components. They need the Claude Design runtime to render, so they won't open in a plain browser, but they are readable source. Layout, copy, colours and states are all in the markup and the small script at the end of each file. Some boards are thin wrappers that set a state on a larger board, for example `CommunityPageJoined` wraps `CommunityPage`.
- **To see the screens rendered**, open `spec/index.html`, which redraws them, or the canvas link above.

When the canvas changes, re-export its `project/` files here, replacing the old ones, and update the version and date above.

Known differences between the canvas and the rules are listed in `docs/STATUS.md`.

## prompts/

Prompts sent to Claude Design, kept so the canvas can be rebuilt or extended. `communities-screens.md` produced the communities and events boards. `counter-phone-screens.md` adds the counter phone screens (D44), staff mode error states and small fixes (D49, copy); built into the canvas on 13 Dec 2026 as boards 18 to 24 and 11b. After it, the action colour changed from orange `#BD4B2D` to burgundy `#962D4F`, so the hex in the older prompts is out of date. `sign-in-countdown.md` adds the sign-in code countdown states (boards 1b and 1c, the countdown on its own line, countdown over, asked too soon); built 14 Dec 2026. `coffee-cup-punch-slots.md` redraws every punch slot as a coffee cup (D53) through the new `PunchCups` component and `MiniPunchRow`; built 14 Dec 2026. `street-and-motion.md` redesigns Explore as a street with the current map as Show all (D57), and replaces the Motion section with a full motion system (D56); written 14 Dec 2026, built 14 Dec 2026 with the flat street look the owner chose: street boards 3a to 3h, storyboards 3c, 3i and 3j, the old map boards kept as Show all 3m1 to 3m5, the "How the street behaves" guide and the Motion board. Later the same day the owner removed the street: the street boards and guide are gone and the map boards are back as they were before; only the Motion board (with street parts taken out) and the café list mini map remain from this work. The "tests" page holds six Explore structures for later, plus test 7, the owner's direction: the map scrolls up only, shows only cafés at the current hut size, one café per row, with the front café in focus. On 14 Dec 2026 the Explore boards were redrawn to that map: `Explore` is now the one scroll-up map component (props: state, focus, width, height, card, sheet), used by 3a to 3f, the Events boards C1a to C1c and the café sheets 4a to 4f; 3c (clusters) was removed and 3f shows the map at 360px wide. Test 8 on the tests page is test 7 with the UX laws fixes; all but its burgundy card button were then applied to `Explore`: no headline, a hint when you swipe the wrong way, and swiping the card up opens the full café page.
