# Status

Last updated: 23 Dec 2026

Keep this page short and true. Only the PM edits it. Earlier versions: `archive/status-2026-12-23.md` and `archive/status-2026-12-17.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion (D1); repo, app ids and internal keys keep the old name.
- **The design changed** on 17 Dec 2026 (D64 to D72). Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **In `main` in the new design:** shared parts and café icons (N1), Explore map (N2), café (N3), check in and wallet with check in at an event (N4, 9.4), counter and staff (N5), sign in and Home (N6a), communities and events (N7), café owner 14.1 to 14.9 (N9b, with the fixes of [PR #68](https://github.com/MZYXPLX/caffe/pull/68)), organiser 13.1 to 13.12 (N9a), leaderboard and challenges 11.1 to 11.6 (N8, [PR #53](https://github.com/MZYXPLX/caffe/pull/53), judged on the phone 20 Dec), the map's cyan following the real challenges ([PR #70](https://github.com/MZYXPLX/caffe/pull/70), judged on the phone 20 Dec), Going on the community page ([PR #86](https://github.com/MZYXPLX/caffe/pull/86), judged on the phone 21 Dec). On 18 Dec the owner confirmed on the phone the map's smoothness ([PR #73](https://github.com/MZYXPLX/caffe/pull/73)) and one café per swipe ([PR #74](https://github.com/MZYXPLX/caffe/pull/74), D95). The rest has not been judged on the phone as a whole.
- **In `main` since 23 Dec:** profile, notifications and Delete account (N6b), offline, permission and error screens (N10), the organiser area, announcements and the community board, all reading the server.
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## How we work now (D96, D134)

One PM session, with helpers inside it: as many as there are jobs that do not depend on each other, up to 15 (D134). Each helper has its own worktree, files, database functions and migration numbers. The one emulator is used in turn, heavy checks on the laptop queue one at a time, and full test runs go to CI. A job ends in one pull request; the PM merges it on green checks and a passing tap-through and sends a preview update; the owner judges batches on their phone (D103, D116).

## Current task

**PM 11, since 23 Dec 2026 (evening).** The pause (D118) is over. The owner gave a new direction, D119 to D134 in `DECISIONS.md`; the rules are in `CLAUDE.md` and the fourteen jobs, with days and exit checks, at the top of `MILESTONES.md`. Everything before 23 Dec is in `archive/status-2026-12-23.md`.

**What the owner's phone and the test database have now**
- `main` at `b1fdd53` in code, sent as preview update group `274eb800-0a71-4fe2-b7bf-e822404190e0`. `caffe-dev` has every database change up to `20261225230000`. [PR #207](https://github.com/MZYXPLX/caffe/pull/207) is in it, with 201, 202, 205 and 206; its fourteen flows passed at the first try. Nobody has tried this version on a phone.
- It still signs in with a phone number and a code. Test accounts: `+923000000002` is an organiser of one sample community and has history; `+923000000001` is the owner of Grove Coffee. Every staff PIN is 0000.
- Until the erase job is merged, Delete account keeps a full copy; undo it with `private.restore_account(id)` in the SQL editor (`supabase/README.md`).

**Running side by side since 23 Dec (one helper each)**

| Work | Job | What it is |
|---|---|---|
| Records | 1 | This direction in the records (`pm11-direction`) |
| Screen fixes | 1 | A strip behind the phone's clock; 5.9 and 11.2 at the largest text |
| Erase after 30 days | 3 | Server, and the words in the app and on the web page (D121) |
| Speed | 2 | Saved copy first, reads together, the next tab early (D122) |
| Sign-in, server first | 3 | Google and Apple, linking, the counter phone code, the test login (D120) |
| New app id and iPhone set-up | 3 and 4 | `app.thecommotion`, every new native package in one build, the flows on a Mac in CI |
| Pushes | 5 | The sender and the phone's half (D123) |
| Verification, server first | 6 | With the admin page (D124) |
| Friends and shared punches, server first | 10 | D128 |
| One-time cards, server first | 13 | D131 |
| Pages for the domain | 9 | Drafts of home, privacy, terms, account deletion, child safety |
| Set-up steps | 3 to 5 | `docs/SETUP-KEYS.md`: Google Cloud first, then Firebase |

**Waits for one of these:** the sign-in screens and the admin's one-time links (sign-in server), the verification screens (its server and the new build), events and walk-ins (verification), paid events (events), chat (friends), hangouts (verification and chat), the QR page (domain).

**Order that matters**
- The new app id does not merge before the preview of job 1 is sent: after it, preview updates no longer reach the test app now on the phone. The owner installs the new test app once, and has to be told.
- Google's 14-day test starts as soon as the Play account is verified and sign-in works; it needs a production set-up first, which needs the owner's word and the cost.
- When two jobs change the same database function, the later migration wins: check before merging.

**After job 1, the owner tries first:** the offline and error screens (18.4 to 18.10) and the person page at the largest text. Nobody has looked at them.

**Not checked yet:** at the largest text, the season result, five of the seven event button states, "No more numbers today", "This community is not available." and the lower half of the pass and the redeem code. At normal text nobody went screen by screen. A photo upload on `caffe-dev` has never run against a real photo store. The deletion page was tried against a stand-in server only, and the new admin pages were never opened in a browser.

**Known gaps**
- Accept and Decline on a person's page (7.15) work on invented data only, until hangouts (job 12). Until then everyone else's page says "You cannot open this page".
- The sheet shows or hides your name per community (7.23); the server keeps one answer for all.
- A person you hide cannot be brought back from a list.
- Board 7.21 says reports are answered within 3 days; the app and server say 24 hours (D117). The sheet needs the change.
- Café photos, and adding someone to the team, still need a developer.

**Waiting for the owner**
- `ACCOUNTS.md`, section 4: the list with dates. First: Apple, Google Cloud, the domain.
- To try the preview on a phone.
- Turn the test sign-in codes in Supabase off once Google and Apple sign-in work.
- The pilot: the area, 3 to 5 cafés, 2 communities, about 20 Android testers.
- `n6b-profile`, an early unmerged branch of three small files, is not needed; deleting it needs their word. So do most of the helper folders in `.claude/worktrees`; look for unsaved files and linked folders first.

**Rules in force:** four failures of one test or flow, then stop and note it (D106); two jobs in a row that fail their checks, then stop and report (D134). Nothing heavy beside the emulator. Real café and community names only in the test database, never in this repository (D105). The owner is still asked first about production, anything public or paid, and accounts only they have (D116). The new build with sign-in and the iPhone build have their word (D120, D132). Never ask for a secret in chat.

## Next

1. Merge job 1, update the test database, send the preview with a short list of what to try.
2. Speed, then sign-in with the new app id in one new build for both platforms.
3. The rest in the order of `MILESTONES.md`.
4. Open question for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`).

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
- **Only test numbers can sign in** until Google and Apple sign-in are built (job 3). Card invites and real numbers will not come: D120.
- **Local Supabase will not start** on the owner's machine until `SEND_SMS_HOOK_SECRET` is set in the local env. CI runs the database tests. `supabase db push` hits the same check; give that one command a throwaway value (`v1,whsec_` and 32 random bytes in base64).
- **The repository is public.** Never commit secrets or real people's data.
- **Android manifest:** remove `SYSTEM_ALERT_WINDOW` and the external storage permissions before the store build (M14).
- **The app id** is still the placeholder; it becomes `app.thecommotion` with the sign-in build (D132). **Staging uses the dev database:** a production project is needed before Google's 14-day test.
- **App icons and splash** are still Expo template images. The debug APK is arm64 only, on purpose.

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
