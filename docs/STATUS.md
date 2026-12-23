# Status

Last updated: 24 Dec 2026

Keep this page short and true. Only the PM edits it. Earlier versions: `archive/status-2026-12-24.md`, `archive/status-2026-12-23.md` and `archive/status-2026-12-17.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion (D1); repo, app ids and internal keys keep the old name.
- **The design changed** on 17 Dec 2026 (D64 to D72). Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **In `main` in the new design:** shared parts and café icons (N1), Explore map (N2), café (N3), check in and wallet with check in at an event (N4, 9.4), counter and staff (N5), sign in and Home (N6a), communities and events (N7), café owner 14.1 to 14.9 (N9b, with the fixes of [PR #68](https://github.com/MZYXPLX/caffe/pull/68)), organiser 13.1 to 13.12 (N9a), leaderboard and challenges 11.1 to 11.6 (N8, [PR #53](https://github.com/MZYXPLX/caffe/pull/53), judged on the phone 20 Dec), the map's cyan following the real challenges ([PR #70](https://github.com/MZYXPLX/caffe/pull/70), judged on the phone 20 Dec), Going on the community page ([PR #86](https://github.com/MZYXPLX/caffe/pull/86), judged on the phone 21 Dec). On 18 Dec the owner confirmed on the phone the map's smoothness ([PR #73](https://github.com/MZYXPLX/caffe/pull/73)) and one café per swipe ([PR #74](https://github.com/MZYXPLX/caffe/pull/74), D95). The rest has not been judged on the phone as a whole.
- **In `main` since 23 Dec:** profile, notifications and Delete account (N6b), offline, permission and error screens (N10), the organiser area, announcements and the community board, all reading the server.
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## How we work now (D96, D134, D138)

One PM session, with three or four helpers inside it at a time, each in its own worktree. A job ends in one pull request. Its flows run once, when the job is finished, by the label `flows`; the other checks run once for every push. The PM merges on green checks and passing flows, updates the test database and sends a preview; the owner judges batches on their phone (D103, D116). iPhone runs wait until the Android version is merged. The PM writes `SESSIONS.md` itself, because a helper's entry there makes every open pull request clash.

## Current task

**PM 11, since 23 Dec 2026 (evening).** The direction is D119 to D134; the fourteen jobs are at the top of `MILESTONES.md`.

**On `main`**
- The whole server of jobs 1 to 7, 10, 11, 12 and 13, joined and tested together ([PR #227](https://github.com/MZYXPLX/caffe/pull/227)): erasing after 30 days, pushes, verification, who sees which event, friends and shared punches, chat, hangouts, one-time cards.
- Speed, and a loading outline of its own for every screen ([PR #236](https://github.com/MZYXPLX/caffe/pull/236)).
- Google and Apple sign-in in the app, with the new app id and every new native package ([PR #229](https://github.com/MZYXPLX/caffe/pull/229), [PR #220](https://github.com/MZYXPLX/caffe/pull/220)).
- The chosen logo in the app (D137, [PR #241](https://github.com/MZYXPLX/caffe/pull/241)).

**The test database, `caffe-dev`,** has every migration up to `20270104140000` and the functions `delete-account`, `send-pushes` and `chat-photo`. 106 of its 185 invented people are verified. No push is sent until the two secrets of `SETUP-KEYS.md` C1 are in the Vault.

**The owner's phone** has the old test app (old id) with the preview of `f2bf6c5`. It gets no more updates from `main`: sign-in changed the native code. **The next one is a new app,** installed once; the old one is then deleted.

**The new test app waits only for `google-services.json`.** The owner does Firebase on the morning of 24 Dec and said to hold the build until then. Ready: both Android signing keys (in the owner's Expo account), the five Google client ids (the three the app needs are in `app/app.config.ts`, all five in Supabase), the logo. Steps: `docs/PREVIEWS.md`.

**Open work**

| Work | Job | Where it stands |
|---|---|---|
| Verification and events in the app | 6, 7 | [PR #238](https://github.com/MZYXPLX/caffe/pull/238); it holds #226 too |
| Paid events, server | 8 | [PR #234](https://github.com/MZYXPLX/caffe/pull/234) |
| Friends and shared punches in the app | 10 | [PR #230](https://github.com/MZYXPLX/caffe/pull/230) |
| One-time cards in the app | 13 | [PR #237](https://github.com/MZYXPLX/caffe/pull/237) |
| Chat in the app | 11 | [PR #240](https://github.com/MZYXPLX/caffe/pull/240), paused half done; after friends |
| The café owner's side, end to end | – | Branch `cafe-owner-side` |
| Website drafts, printed QR card and counter sign | 9 | [PR #213](https://github.com/MZYXPLX/caffe/pull/213); not live, not printed. The owner reads them, then a lawyer |
| Paid event screens, hangouts connected | 8, 12 | Not started. Paid events after #234 and #238, hangouts after chat |

**Never checked anywhere:** a real Google or Apple sign-in; a push; the iPhone (no run has passed yet); two real phones scanning each other or chatting; a printed card read by a camera; the admin pages in a browser; any screen of 23 and 24 Dec on a real phone.

**Rules in force:** four failures of one test or flow, then stop and note it (D106); two jobs in a row that fail their checks, then stop and report (D134). Nothing heavy beside the emulator. Real café and community names only in the test database, never in this repository (D105). The owner is still asked first about production, anything public or paid, and accounts only they have (D116). The new build with sign-in and the iPhone build have their word (D120, D132). Never ask for a secret in chat.

## Next

1. Merge the open work in the order of the table, then paid event screens and hangouts.
2. The new test app, once `google-services.json` is in; the owner tries sign-in first.
3. Preview updates again from `main`, with a short list of what to try.
4. The iPhone runs, then job 14: security review, a cheap phone, production (needs the owner's word and the cost), the store listings.
5. Open questions for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`); and the four gaps in the website pages.

## Known issues

**New design**
- **Tests time out on the owner's computer** when several test runs go at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **The design sheet's Motion page** still shows the old follow-the-finger map rule. D95 and `CLAUDE.md` are right.
- **The design sheet and the repo copy match** since 21 Dec 2026: version `1797729891-ea6c` (cyan is back; the pictures in `design/images/` were not redrawn, so boards with XP colour and board 11.1 show the older look), which says Commotion and has a build status board, 1.5. The sheet still draws phone numbers, codes and SMS (6.1 to 6.10, 7.6, 15.x, 16.12), which D120 replaces, and has no boards for verification, friends, chat between friends, paid events or one-time cards.

**Carried over, still true**
- **A scanned code lasts 30 to 60 seconds** (one window either side). A barista who takes longer sees "That code is out of date" and scans again. Watch in S5 and the pilot (M6).
- **Simulated barista edge cases, untested:** if the phone is locked while the barista waits for the next code, the scan may still go through on the expired pass; with "The phone's own" location the map can jump to the front when two cafés swap places (look again in M7).
- **Reward lines and D48.** Rewards are used at any café of the brand. Where a board says punches can only be redeemed at one café, use the brand wording.
- **Short café names for the counter:** the real `card_state` and `counter_staff` must send a short name ("Grove card"), and `brands` has no `short_name` column yet. Add it in M5; until then the app shows the full name.
- **Grove has 8 slots in the server seed;** the sheet and invented data use 6. Match them when M5 connects the screens.
- **Local Supabase will not start** on the owner's machine until `SEND_SMS_HOOK_SECRET` is set in the local env. CI runs the database tests. `supabase db push` hits the same check; give that one command a throwaway value (`v1,whsec_` and 32 random bytes in base64).
- **The repository is public.** Never commit secrets or real people's data.
- **Android manifest:** remove `SYSTEM_ALERT_WINDOW` and the external storage permissions before the store build (M14).
- **Google's sign-in screen stays on Testing** until the website is live; it must be published before the launch (`SETUP-KEYS.md`, brand verification). **Staging uses the dev database:** a production project is needed before Google's 14-day test.
- **The debug APK** is arm64 only, on purpose.

## Risks

- **Accounts and store reviews.** Android cannot open to everyone before about 19 Jan 2027 (D133), and Apple's approval has no stated time. Apple may ask for more than a word filter in chat, and neither store names a screenshot as proof of payment.
- **Verification by hand.** Nobody can join an event or hangout while no reviewer is there; the owner covers 12 to 10 pm.
- **Apple sign-in on Android** stops if its key is not renewed every 6 months.
- **Café adoption at the counter.** The loop only works if baristas scan most orders in busy hours. The pilot tests this.
- **Organiser follow-through.** Launch needs 8 or more communities running at least one event a month.
- **Map speed.** The new map draws far more than the old one. If it cannot hold 30 frames a second on a mid-range phone, simplify the streets before anything else.

## Blocked on the owner

- **What the app needs from the owner, with dates:** `ACCOUNTS.md`, section 4.
- **The 18 questions on board 1.4** and the store-rule questions are settled as defaults (D115, D117), except the store category; the owner can change any.
- A WhatsApp number for help (7.10) before production.
- A lawyer on the name (`docs/BRAND-NAME.md`), the verification videos and payments between users.
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
