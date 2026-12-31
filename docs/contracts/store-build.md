# What the app in the stores leaves out

Written 31 Dec 2026, from the code and from a production bundle that was opened and read. Apple forbids features that are in an app and hidden or asleep (guidelines 2.3.1 and 2.5.19), and wants every feature described and within reach of its reviewer. So a production build does not close those screens: it does not have them. The code stays in the repository, and dev and staging builds have all of it.

## How it works

- [`app/storeBuild.js`](../../app/storeBuild.js) is the list: what is left out, why, and what stands in its place.
- [`app/metro.config.js`](../../app/metro.config.js) keeps those files away from the bundler when `APP_ENV` is `prod`. The router then finds no such screen. A screen that stays and asks for a file that is gone gets the one that stands in for it (`app/src/storeBuild/`), which draws nothing.
- [`app/babel/store-build.js`](../../app/babel/store-build.js) writes the answer in place of each switch and of each question about the build, so the half of a screen that can never run is dropped too.
- **The switches stay where they were**, one place each: `LEADERBOARD_SHOWN`, `PHONE_CODES`, `PUSHES_WORK`. Turn one on and its screens are in the next store build, with nothing else to change.
- **An address to a screen that is not there** ends where every unknown address ends: `+not-found`, which goes to Explore.
- **Nothing after the `?` of a link from outside is read** in a production build (`app/src/app/+native-intent.tsx`). On test builds the boards use it to draw a screen in one of its states. In the store build such a link could fill in a form with an invented café, or show any words as an error of ours.

It changes nothing native, so the fingerprint is the same before and after, on both phones, for staging and production (`npx expo-updates fingerprint:generate`, 31 Dec 2026).

## What keeps it true

| Check | Where |
|---|---|
| Every file in the list is there, no screen that stays asks for one that is gone, and a stand-in has every name it is asked for | `app/__tests__/store-build.test.ts` |
| The screens left out are the ones the first version closes, no more and no fewer, and the address of each ends on Explore | `app/__tests__/first-version.test.tsx` |
| The finished bundle has none of the files and none of their words | `app/scripts/check-store-bundle.mjs`, in App CI on every change |
| A file that stays and imports one that is gone stops the build | the bundler itself |

## What was in the bundle, and what is now

"On in an installed store build" asks whether anybody could turn it on there: with a link, a setting, seven taps or an update. The store app takes no updates (`updates.enabled` is false in production), and what kind of build it is was written into it when it was made.

| What | What turns it on | On in an installed store build | Now |
|---|---|---|---|
| The preview page, the gallery, "Not built yet" | A dev or staging build | No. Their addresses went to Explore | Gone |
| The invented world: people, cafés, visits, the simulated barista | A dev or staging build | No | Gone (126 files) |
| A board's state in an address, such as `hangouts/start?board=filled` | The preview page | **Yes, with a link.** It filled in an invented café | Closed |
| Leaderboard, seasons, challenges, XP | `LEADERBOARD_SHOWN` | No | Screens gone. What stays is below |
| Signing in with a number and a code, deleting with one | `PHONE_CODES` | No. The server refuses it too (`phone_codes`) | Gone |
| Adding a customer by number at the counter | `PHONE_CODES` | No. The server answers `phone_off` | Gone |
| One-time cards | Nothing since 26 Dec 2026 | No | No code of theirs is left in the app. The web address `/c/` still opens it, on Explore: taking it out needs a native build |
| Help, and "Is this your café?" | A WhatsApp number for the team | No | Help is gone, the button is not drawn |
| The question about notifications, and their switches | `PUSHES_WORK` | No | Gone until it is on |
| The camera, scans and video that are simulated | The web, or the invented world | No | Gone, but for one button's words in the counter's scanner, which only the invented world draws |
| The report of a crash, the preview bar, "An update is ready" | A dev or staging build | No | Gone |
| The router's own list of every screen (`/_sitemap`) | It adds it by itself | No. Its address went to Explore | Gone |
| The reviewers' sign-in, seven taps on "Commotion" | A build that knows the review database | **Yes, on purpose** | Stays. It is described in the notes for the reviewers, and reaches the review database only |

**What stays of XP and seasons, and why.** Reading them from the server (`app/src/data/live/`), because Home and the check-in ask for everything at once, and because "Download my data" has to give a person all that is kept about them, XP by season among it. Their words also stand in a few sentences that nothing calls. No screen shows any of it.

## When something is switched on

- **The leaderboard:** `LEADERBOARD_SHOWN`. Describe it to the reviewers (section 4 of `docs/STORE-LISTINGS.md`).
- **Pushes:** `PUSHES_WORK`. It is read as a production build would work it out, for each phone.
- **Help:** `on: true` in its part of `app/storeBuild.js`, `'profile/help'` in `ROOT_SCREENS` of `app/src/lib/firstVersion.ts`, and the number.
