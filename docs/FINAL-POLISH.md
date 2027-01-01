# Final polish before launch

The owner's word of 26 Dec 2026: do these as the final improvement before the app launches. It is the last pass over the looks, in job 14 (`MILESTONES.md`), after the audit fixes are merged and before the store pictures are taken.

The list comes from a reel about 17 small things that make a site look unfinished (Leo Hartman, https://www.instagram.com/reel/DhYRcUPMYfr/), watched on 26 Dec 2026 without its sound, in our own words. The reel is about websites, so each point says what it means for Commotion. The design sheet and `CLAUDE.md` win where they disagree with the reel.

"Now" is what a quick look at the code showed on 26 Dec 2026. Nothing has been changed yet, and no screen was checked for this.

## In the app

| No. | Improvement | For Commotion | Now | Done |
|---|---|---|---|---|
| 1 | Line things up on as few edges as possible | On every screen, icons, headings, text and buttons start on the 20px gutter (16px on narrow phones) or one inner edge | To check, screen by screen | [ ] |
| 3 | Movement never looks choppy | Our rule is stricter: 60 frames a second on a mid-range Android phone, never below 30. The map, the sheet and the punches landing | Measured on an emulator only; needs a real phone | [ ] |
| 4 | All greys come from one family | Backgrounds, cards, lines and muted text share one cool tint | The tokens do (hues 200 to 214). No stray colour codes in screens or components | [ ] |
| 5 | Button labels stay on one line | Every button at 360px wide and normal text size. With the largest text a label may wrap, but is never cut off | To check | [ ] |
| 6 | Fades end softly, with no hard line | The only gradient we allow is the light on the ground under a café | To check on a real phone | [ ] |
| 7 | Nobody can mix up 0 and O in a code | Counter codes, one-time role codes | Safe: these codes never use 0, O, 1, I or L | [ ] |
| 8 | Things that overlap fade as one | Cafés out of focus (50%) and closed cafés are drawn in layers that must not show through each other. The same for overlapping faces, wherever they are drawn | To check, starting with `CafeIconSkia.tsx` | [ ] |
| 9 | A highlight reaches past the text, and the text stays in line | Your own row on the leaderboard, a chosen name or chip, a selected row in a list | To check | [ ] |
| 10 | Messages for "good" and "wrong" use our own colours | `caution` and `danger` only, never a plain green or red | In the rules; check the screens | [ ] |
| 12 | Nothing slides sideways by accident | Long café names, links in a chat, long first names, with the largest text too | To check | [ ] |
| 13 | No thin letters at small sizes | Only weights 400 and 600, and Lora at 500 | In the rules; check labels at 12px and 13px on a real phone | [ ] |
| 14 | Urgent things say so in words, not only in colour | Closing soon, reward ending, waiting for payment, declined. Also the pink dot on the ticket icon and the coloured rings on the map, which need spoken labels | To check | [ ] |
| 16 | Shadows take the colour they fall on | Few shadows are left: the café sheet, the map card, sheets, the banner and a photo being moved | To check | [ ] |
| 17 | Opening quote marks hang outside the text | Only if we show quotes, such as reviews or prompt answers | No quote marks found in the app; likely nothing to do | [ ] |

**Found by piece 7, for the same look:** on low phones a café in the right column has its name well to the left of the building (5.15 and 8.16, usual text), because there is no room above it. Lowering that café a little on the map would let the name stand over it.

## On the website and the admin pages

| No. | Improvement | For Commotion | Now | Done |
|---|---|---|---|---|
| 2 | Every page has a title, a description and a picture for shared links | It matters most for invite links sent on WhatsApp | The drafts ([PR #213](https://github.com/MZYXPLX/caffe/pull/213)) have a title and a description, but **no picture**, so a shared link shows none | [ ] |
| 11 | The box you are typing in keeps its ring | The website and the admin | Both have one; check it can be seen on every field | [ ] |
| 15 | A full-height page does not jump when the phone's address bar hides | The website on a phone | The website drafts set no full height; the admin does (`100vh`), and is used on a computer | [ ] |

Point 10 of the reel, "use your own design system", is our rule for the website and the admin too.

## How to do it

1. One helper takes a picture of every screen at 360px, at a normal width and with the largest text, and goes through the list.
2. The owner looks at the result on their phone. Points 3, 6 and 13 can only be judged there.
3. A point is ticked when it is checked, also when nothing had to change.
