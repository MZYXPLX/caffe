# Status

Last updated: 18 Dec 2026

Keep this page short and true. Only the PM edits it. The page before the redesign is `archive/status-2026-12-17.md`; the parallel build of 17 Dec is in this file's git history and in `SESSIONS.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion (D1); repo, app ids and internal keys keep the old name.
- **The design changed** on 17 Dec 2026 (D64 to D72). Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **In `main` in the new design:** shared parts and café icons (N1), Explore map (N2), café (N3), check in and wallet with check in at an event (N4, 9.4), counter and staff (N5), sign in and Home (N6a), communities and events (N7), café owner 14.1 to 14.9 (N9b). On 18 Dec the owner confirmed on the phone the map's smoothness ([PR #73](https://github.com/MZYXPLX/caffe/pull/73)) and one café per swipe ([PR #74](https://github.com/MZYXPLX/caffe/pull/74), D95). The rest has not been judged on the phone as a whole.
- **Not yet in `main`:** leaderboard and challenges, organiser, profile and notifications, offline and error states, joining it all up (N8, N9a, N6b, N10, N11).
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## How we work now (D96)

Since 18 Dec 2026 there is one PM session and nothing else running: no manager, no worker sessions, nothing in parallel. The PM gives one small job at a time to a helper inside its own session, with a short brief. Each job ends in one pull request and one preview update; the owner judges it on their Android phone, and the PM merges only on the owner's word and green checks. Each job's tokens are measured and told to the owner. Why: the parallel build of 17 Dec used about 864 million tokens in two days and the result fell short of the design.

Every old session (PM 3, N7, N8, N9a, N9b, N6b and the two map trials) is archived, not deleted, and will not be resumed. Their unsaved work was pushed to its branches on 18 Dec.

## Current task

PM 4 handed over to a fresh PM on 18 Dec 2026. Next job: the last two organiser fixes on PR #66 (13.1, 13.10), as the first test of the narrow helper `builder` (`.claude/agents/builder.md`: only read, edit, write, shell and search, so a smaller starting load). A helper type loads only when a session starts.

Open work, all paused:

| What | Branch | State |
|---|---|---|
| N8 Leaderboard and challenges, 11.1 to 11.6 | `n8-season` ([PR #53](https://github.com/MZYXPLX/caffe/pull/53)) | Accepted by the old PM; `main` merged in on 18 Dec. Needs the owner's phone check, then merge |
| Map challenge colours | `n8-map` ([PR #70](https://github.com/MZYXPLX/caffe/pull/70)) | Touches the map files PRs #73 and #74 changed: expect conflicts. The owner sees 5.1 on the phone before it merges |
| N9a Organiser, 13.1 to 13.12 | `n9a-organiser` ([PR #66](https://github.com/MZYXPLX/caffe/pull/66)) | `main` merged in and five leftovers fixed on 18 Dec (`a7fd1aa`; preview update `d73d2b43-057c-4671-bf9d-3bebde3c95d8`, not yet seen on the phone): labels on 13.5 and 13.8, long name on 13.5, 13.5 date, no cross on 13.7, walk times. Left at 200% text: 13.1 stacked buttons, 13.10 last request cut off. 13.6 already reads \"Tonight 9 to 11 pm\" in code: ask the owner what is wrong |
| N9b Café owner fixes | `n9b-fixes` ([PR #68](https://github.com/MZYXPLX/caffe/pull/68)) | Not checked against the design |
| "Going" on 12.4 and 13.1 | `n7-going`, no PR | WIP commits, unchecked. Going shows to any member who has not answered when the event has places and is open to all |
| N6b Profile and notifications | `n6b-profile`, no PR | WIP, barely begun: three files of data types |

## Next

1. The owner's answer on the helper test (PR #66's leftovers).
2. One job at a time, each judged on the phone: PR #66, PR #68, PR #53, PR #70, the Going fix, N6b, N10, N11 (briefs in `BUILD-BRIEFS.md`, order in `MILESTONES.md`).
3. **Test build** from `b775f29`, ready 17 Dec 2026 ([build page](https://expo.dev/accounts/mzyxplx/projects/caffe/builds/449496d1-adbd-4798-9c9e-f642ca9b806c)). New screens reach it as preview updates (`docs/PREVIEWS.md`); the last ones carried the map trials of 18 Dec. **Until the owner allows another build, add no native package and do not change `app.config.ts`, the `scripts` in `app/package.json` or `app/.gitignore`.**
4. On `caffe-dev` after the rename: `npx supabase db push`, then redeploy `send-sms` and `staff-add-customer`.
5. Open question for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`).
6. D25 (map walk times, M7) and D26 (café pricing, pilot) can wait until after S5.

## Known issues

**New design**
- **Tests time out on the owner's computer** when several test runs go at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **Blank street at 360px:** on 14.1 and 8.6 the street behind the café drew blank in the web preview. Not yet found out whether it is the app or the picture tool.
- **Café building and colour** are in the app's data layer only. The `cafes` table and the admin need the two fields before M7.
- **Map challenge colour changes** (17 Dec 2026): "Late shift" goes, and cyan follows the person's unfinished challenges, the same list as 11.4. PR #70 does it; the owner sees the map on the phone before it merges.
- **The design sheet's Motion page** still shows the old follow-the-finger map rule. D95 and `CLAUDE.md` are right.
- **The sheet still says Caffe** in its copy. The app says Commotion.

**Carried over, still true**
- **A scanned code lasts 30 to 60 seconds** (one window either side). A barista who takes longer sees "That code is out of date" and scans again. Watch in S5 and the pilot (M6).
- **Simulated barista edge cases, untested:** if the phone is locked while the barista waits for the next code, the scan may still go through on the expired pass; with "The phone's own" location the map can jump to the front when two cafés swap places (look again in M7).
- **Redeem code has no server support.** The read-out digits are invented, and the redeem QR is the check-in pass code. Needs a decision before M5.
- **Reward lines and D48.** Rewards are used at any café of the brand. Where a board says punches can only be redeemed at one café, use the brand wording.
- **Short café names for the counter:** the real `card_state` and `counter_staff` must send a short name ("Grove card"), and `brands` has no `short_name` column yet. Add it in M5; until then the app shows the full name.
- **Grove has 8 slots in the server seed;** the sheet and invented data use 6. Match them when M5 connects the screens.
- **Card invites do not send yet.** They need the WhatsApp template `caffe_card_invite` approved with the new name (text in `supabase/README.md`) and the `INVITE_LINK_URL` secret.
- **Real phone numbers cannot sign in yet:** WhatsApp is not configured on `caffe-dev`; test numbers work.
- **Local Supabase will not start** on the owner's machine until `SEND_SMS_HOOK_SECRET` is set in the local env. CI runs the database tests. `supabase db push` hits the same check; give that one command a throwaway value (`v1,whsec_` and 32 random bytes in base64).
- **The repository is public.** Never commit secrets or real people's data.
- **Android manifest:** remove `SYSTEM_ALERT_WINDOW` and the external storage permissions before the store build (M14).
- **Production app id** is a placeholder until D42, needed before the first Play upload (M6). **Staging uses the dev database:** create staging and production projects before the pilot (M6).
- **App icons and splash** are still Expo template images. The debug APK is arm64 only, on purpose.

## Risks

- **Code and invite delivery.** Sign-in and invites go by WhatsApp first with SMS fallback (D20). Business verification and templates can take weeks and must pass before the pilot (M6). No SMS gateway is chosen.
- **Café adoption at the counter.** The loop only works if baristas scan most orders in busy hours. The pilot tests this.
- **Organiser follow-through.** Launch needs 8 or more communities running at least one event a month.
- **Map speed.** The new map draws far more than the old one. If it cannot hold 30 frames a second on a mid-range phone, simplify the streets before anything else.

## Blocked on the owner

- A WhatsApp number for help (7.10) before production.
- Trademark check of "Commotion" by a lawyer before launch, and the domains in `docs/BRAND-NAME.md`.
- Accounts, step by step in `docs/ACCOUNTS.md`: Google Play Console (needed by M6), Apple Developer (later), Meta business verification for WhatsApp (needed by M6).
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
