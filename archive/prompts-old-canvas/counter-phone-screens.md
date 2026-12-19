Add the counter phone screens and the missing staff mode states to the existing "Caffe app design" canvas. Keep every existing board, token and component. Build the new boards from the same components (staff band, buttons, cards, inputs, stepper, mini punch row) so they read as part of the same staff mode, not a new section.

## Context

Caffe is a café app for Lahore. Staff mode runs on the café's shared counter phone. An owner sets the phone up once from their own Profile and is then signed out of it. At the start of a shift a barista taps their name and enters their own 4-digit PIN. The phone locks back to the name list on End shift or after 10 minutes idle. A shift lasts at most 12 hours. After 5 wrong PINs that person is blocked for 5 minutes. Every punch records the barista who gave it. A barista's PIN unlocks counter jobs only. Turning counter mode off needs an owner to sign in with their own number. The canvas was made before this was decided, so none of these screens exist yet.

## Design rules (unchanged, apply to every new board)

- Tokens: bg #090C10, surface #161C22, surface-inner #242C31, line #384048, text #F3F5F6, text-muted #8B96A0, pink #FF7ABF, cyan #74E4DF, lime #DAF77F, action #BD4B2D, caution #F2B66D, danger #FF8F8F.
- Pink is for punch cards and rewards only, cyan for cafés only, lime for XP only. Errors use danger, warnings use caution.
- Staff mode: orange staff band "Staff mode · Grove Coffee" at the top, no tab bar, 56px tap targets, one action-coloured primary button per screen with white text.
- Lora 500 for headings (screen 34/40, section 20/26). Atkinson Hyperlegible Next for everything else (body 16/24, small 14/20, labels 13/18). Tabular figures for PIN dots, times and counts.
- Radii: cards 24, inner boxes 16, buttons 16, chips 10. Nothing pill-shaped. Staff cards and list rows have a 1px line border.
- 1.5px outline icons, Lucide style.
- Copy: British spelling, sentence case. No emoji, no em dashes, no exclamation marks, no hype. Never "points" or "club". Never guess a customer's gender: use their first name, not "her" or "his".
- Invented examples only. Café: Grove Coffee (Gulberg III). Owner: Hina Saleem. Baristas: Bilal Ahmed, Sana Javed. Customer: Ayesha Rana, +92 300 ••• 4567.

## Changes to existing boards

1. **Sheet (CafeSheet and the component):** remove the 1px line on the sheet's top edge. The one shadow alone sets the sheet off the map.
2. **13a Staff: scan result:**
   - The drinks stepper goes up to the café's limit, up to 20, not 10.
   - Remove every "bingo" line.
3. **15b Staff: undo confirmation:** "Her Grove card goes back..." becomes "Ayesha's Grove card goes back...".
4. **14 Staff: add customer:** "They get an SMS link" becomes "They get a link by WhatsApp or SMS".
5. **12 Staff: scanner:** under the band, show who is on shift ("Bilal Ahmed on shift") with a secondary "End shift" button at the bottom.
6. **11 Profile and settings:**
   - For an owner, add a row "Set up this phone as the counter".
   - Under it: "You own Grove Coffee. Make this phone the café's shared counter phone: baristas unlock it with their name and PIN."
7. Remove "bingo" wherever it still appears: Components, MapKit, Notifications, RewardReady, SignInWelcome, StaffScanResult.
8. CafeSheet uses #F2B66D directly. Use the caution token instead.

## New boards, in the Staff mode section

### 18 Counter: set up this phone
- Reached from Profile. Headline "Set up as the counter for Grove Coffee".
- Body: "Baristas at Grove Coffee will tap their name and enter their PIN on this phone. You will be signed out here, so owner actions stay on your own phone."
- Primary "Continue", secondary "Back".

### 19a Counter: tap your name
- The counter's home when no one is on shift. Headline "Tap your name".
- One 56px row per staff member: initials, name, and "Owner" as a label for owners.
- Small muted line at the bottom: "Locked after 10 minutes without use." Shown only when it locked itself.
- Text link at the bottom: "Turn off counter mode".
- Empty state: "No staff yet. The Caffe team adds staff and sets their PINs."

### 19b Counter: enter PIN
- Header "PIN for Bilal Ahmed" with back.
- Four PIN dots, then a large 3 by 4 number pad (56px keys, inner-box radius) with delete.
- Show these states as variants on the board:
  - empty;
  - two digits entered;
  - wrong PIN: danger line "Wrong PIN. 3 tries left before a 5-minute lock.";
  - blocked: the pad is disabled and dimmed, the dots are hidden, caution line "Too many wrong PINs. Try again in 4 minutes.", and secondary "Back to names";
  - no PIN set: "No PIN is set for you yet. Ask the Caffe team to set one."

### 19c Counter: shift ended
- The name list with a short muted notice at the top, "Shift ended.", which fades after a few seconds.

### 20a Counter: turn off counter mode
- Headline "Turn off counter mode".
- Body: "Only an owner of Grove Coffee can turn off counter mode. Sign in with your own number; you are signed out again when you finish."
- Primary "Sign in as owner", secondary "Keep counter mode".
- After the owner signs in, a confirm variant: "This phone stops being the counter for Grove Coffee. Baristas will not be able to unlock it, and you will be signed out." Primary "Turn off counter mode", secondary "Keep counter mode".
- Variant for a signed-in account that is not an owner: "This account cannot turn off counter mode."

### 20b Counter: turned off elsewhere
- Headline "This phone is no longer the counter".
- Body: "The counter phone for Grove Coffee was turned off by an owner or the Caffe team. An owner can set it up again from Profile."

### 21 Staff: scanner states
- **Camera access off:** an icon, "Caffe needs the camera to scan codes.", primary "Allow camera".
- **Scan problems.** One board with stacked variants, each a short title and one line, plus primary "Scan again":
  - "Not a Caffe code": ask them to open Check in in the Caffe app and show that code.
  - "That code is out of date": ask them to show the code on their screen now; a screenshot does not work.
  - "Signed out of Caffe": ask them to sign in again on their phone, then show the new code.
  - "Code already used": it was used at another café; ask for the next code.
  - "That punch was undone": ask for the next code.
  - "They work here": staff cannot earn punches or XP where they work; nothing was added.
  - "No connection": check the connection and try again.
- **Repeat scan:** the punches added screen with a muted notice, "This code was already recorded. Nothing was added twice."

### 22 Staff: undo refused
A small card variant for each case, on the punches added screen:
- "More than 10 minutes have passed, so this punch cannot be undone."
- "They have had a newer visit since, so this one cannot be undone."
- "A reward from this visit has been used, so it cannot be undone."

### 23 Staff: reward problems
On the reward ready scan result, a caution line in place of "Redeem free drink" for each case:
- "Reward used on 3 Sep at Grove Coffee"
- "This reward expired on 3 Sep"

### 24 Staff: add customer results
- **Added:** "Ayesha's Grove card has 2 punches. A link is on its way to +92 300 ••• 4567." Primary "Scan next customer".
- **Added, message not sent:** the same, with a caution line, "The message did not go out. Ask them to download Caffe and sign in with this number."
- **Has the app:** "This number already uses Caffe. Scan their check-in code instead." Primary "Scan code".
- **Works here:** "This number belongs to staff at Grove Coffee. Staff cannot earn punches here."
- **Invalid number:** the input in its error state, "Type 10 digits starting with 3."

## Layout on the canvas

- Put boards 18 to 20 in the Staff mode section, before 12 Staff: scanner, under a sub-heading "Counter phone". Put boards 21 to 24 after the existing staff boards.
- Give every board a title and a short caption like the existing boards.
- Keep board numbers in the titles, as above.
