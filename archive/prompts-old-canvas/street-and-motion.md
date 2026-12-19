Redesign Explore as a street (D57) and add a full motion system (D56) on the existing "Caffe app design" canvas. Keep every other board, token and component as it is, apart from the Motion section, which this replaces.

## Context

The owner tried the first screens on a phone and found them stiff. Caffe should feel smooth and polished, with state of the art motion: movement that follows the finger, can be caught mid-move, and settles naturally. The owner also wants Explore to open on a single street of cafés instead of the full map. The current map (boards 3a to 3e, C1a to C1c and "How the map behaves") is not dropped: it becomes the "Show all" view.

The transitions are the heart of this request. Where the canvas allows it, make the street, the café sheet and Show all interactive prototypes, not only still frames.

## Part 1: The street

### What it is
- One zigzag street in the same isometric night style as the map: the dark grid floor, glowing glass huts, labels and halos.
- The street starts at a "You are here" dot at the bottom of the screen. It runs up and back into the distance, turning along the grid's two directions, with cafés along it in order.
- The café nearest the bottom is the focus. Its hut is the largest, at street zoom size 96px, with a filled label. The next three or four cafés sit further up the street, smaller and quieter.
- Hut colours keep their meaning:
  - pink: you hold a punch card there;
  - lime: it counts toward an active challenge;
  - cyan: any other café.
- Closed huts, the reward sparkle, the lime diamond and community marks on stems work as they do on the map.

### Where each café really is
- The street is an order, not a path, so it draws no walking route.
- **Real relation:**
  - each label shows the walk time;
  - the focus café also shows its distance and direction, for example "350 m north-east";
  - a small direction arrow turns with the phone's compass to point at the café.
  - Use no new colour for the arrow: white, or pink if you treat it as part of the route.
- **The real route** stays on the Show all map.

### Using it
- Tap the focus hut: the café sheet rises to peek, with the content of boards 4a to 4f. Swipe the sheet up for half, then again for the full café page.
- **Moving along:**
  - Swipe down on the street to pull the next café down into focus.
  - Swipe up to go back one.
  - Tapping above the focus also brings the next café down.
  - Swipes on the sheet still move the sheet.
  - Show the owner this swipe direction clearly, as it is a default (D59) for them to confirm.
- Show where the customer is in the list, for example "2 of 13". A first-time hint teaches the swipe, and goes away once the customer has used it.
- Screen reader users get "Next café" and "Previous café" actions, so nothing depends on a swipe alone.

### Order and filters
- An order control at the top: "Nearest first" (the default) and "Top ranked". Add another order only if it clearly earns its place.
- **Filters stay as they are:** Open now, My cards, Events. With a filter on, every café stays on the street:
  - cafés that do not match are dimmed;
  - moving along skips to the next café that matches;
  - the count follows the filter, for example "2 of 5 open".
  - If nothing matches, show a state like 3d with a way out.
- **Location off (D58, a default):**
  - the street starts at the top-ranked café;
  - there are no walk times, distances or arrows;
  - a line offers to turn location on, as 3e does.

### Show all
- A "Show all" control at the top.
- **The transition:** the street zooms out, and each hut moves from its place on the street to its real position. The street becomes the full map of boards 3a and 3c, with clusters, labels and the route as the map guide describes.
- **Getting back:**
  - tapping a hut zooms back in to the street, with that café as the focus;
  - a "Back to street" control does the same with the last focus.
- The ranked list (5a) stays one tap away from the top bar, as now.

### Boards
- Explore now opens on the street. Make the street boards the main 3 series, and retitle the current map boards as Show all states, so a builder can tell them apart.
- **Street boards:**
  - default;
  - focus tapped with the sheet at peek;
  - moving to the next café, as a storyboard;
  - order control open;
  - a filter on;
  - Events on;
  - location off;
  - nothing open.
- **Show all boards:**
  - a storyboard of street to map;
  - a storyboard of map back to street.
- **A new guide, "How the street behaves",** next to "How the map behaves":
  - order;
  - focus;
  - swipes and taps;
  - filters;
  - direction;
  - Show all;
  - location off;
  - accessibility;
  - limits for mid-range phones.

## Part 2: The motion system

Replace the four-row Motion section with a full motion board that a developer can build from without guessing.

### Principles
- Movement follows the finger exactly while it is down.
- Every animation can be caught mid-move and reversed.
- Releases settle with springs that carry the speed of the flick, not with fixed timers.
- A tap shows a pressed state within one frame.
- **Continuity:** things grow from what was tapped:
  - the hut into the sheet;
  - the sheet into the full café page, as one surface. Today a separate page slides in over the sheet, which feels stiff.
  - the street into the map.
- Calm, not bouncy. Little or no overshoot, and one main thing moving at a time.
- Only position, scale and opacity animate, so it holds 60 frames a second on a mid-range Android phone, and never drops below 30.

### Tokens
Name a small set for code:
- **durations:** for example fast, standard and slow;
- **easing curves;**
- **springs:** each with response and damping, for example the sheet, the street and the map camera;
- **press:** scale and opacity.

Draw each curve.

### Interactions to specify
For each one, give:
- the trigger;
- what moves, and from where to where;
- its token;
- what happens if it is interrupted;
- the haptic, if any;
- the reduced motion version.

1. Taps: buttons, cards, list rows, chips and icon buttons.
2. Tab switches.
3. Pages going forward and back, including the system back gesture.
4. **The bottom sheet:**
   - peek, half and full;
   - dismissing it;
   - resistance at the ends;
   - how far a flick must go to change height;
   - what the map does behind it.
5. **The street:**
   - next and previous;
   - tap above;
   - changing order;
   - a filter dimming and undimming huts;
   - Show all and back.
6. **The map (Show all):**
   - pan with momentum and soft edges;
   - pinch and double tap;
   - easing to a hut;
   - clusters merging and splitting;
   - the route drawing;
   - community marks appearing.
7. **Punch card moments:**
   - a punch landing (today 240 ms per cup, 80 ms apart);
   - reward ready;
   - the check-in pass timer;
   - check-in success;
   - a reward redeemed.
8. **XP:**
   - numbers counting up;
   - a leaderboard row moving to its new rank.
9. **Content:**
   - loading placeholders giving way to content;
   - pull to refresh;
   - rows added and removed.
10. **Controls:**
    - toggles;
    - the stepper;
    - the People, Communities and Challenges switch;
    - Map and List;
    - the sign-in code boxes filling;
    - error lines appearing.
11. **Staff mode:**
    - the scan result appearing;
    - Confirm;
    - Undo.

    Faster and plainer than customer screens, because the counter is busy.
12. Banners and short notices.

### Haptics
- Say which moments get a light, medium or success buzz, for example a primary button, a punch confirmed, or check-in done.
- Say which moments get a warning buzz, for example a refused scan.
- No haptics on scrolling or on every tap.

### Reduced motion
- Keep "cuts and 120 ms fades only, route appears whole", and give the version for each interaction above.

## Rules
- Colours keep their single meanings:
  - pink: punch cards, rewards, the walking route and the pass timer;
  - cyan: cafés, ratings, ranks and reviews;
  - lime: XP, leaderboard and challenges.
- No new accent colour.
- No confetti, parallax, scroll-triggered animation or cursor effects.
- No gradients except the soft halo under huts. Nothing pill-shaped.
- No emoji, em dashes or exclamation marks. British spelling, sentence case.
- Tap targets at least 48px, and 56px in staff mode.
- Every board works at 360 wide and at the largest font size.
- Every hut has a spoken label, for example "Grove Coffee, your card, 4 min walk, north-east, open until 6 pm".
- All cafés and people stay invented.
