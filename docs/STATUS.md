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

## How we work now (D96)

Since 18 Dec 2026 there is one PM session: no manager and no worker sessions. Until the end of 24 Dec 2026 it may run up to three helpers at once (D104). Otherwise the PM gives one small job at a time to a helper inside its own session, with a short brief. Each job ends in one pull request and one preview update; the PM merges it when its checks are green and its tap-through on the emulator passes, and the owner judges batches on their Android phone; what they dislike becomes a fix job (D103). A job with no tap-through needs the owner's word. Each job's tokens are measured and told to the owner. Why: the parallel build of 17 Dec used about 864 million tokens in two days and the result fell short of the design.

Every old session (PM 3, N7, N8, N9a, N9b, N6b and the two map trials) is archived, not deleted, and will not be resumed. Their unsaved work was pushed to its branches on 18 Dec.

## Current task

**Handover, PM 10 to the next PM (23 Dec 2026, afternoon).** Everything before today is in `archive/status-2026-12-23.md`; read it only if you need the history.

**Building is paused (D118).** The owner: "Pause development after the most recent task is completed only run tests on everything". So: no new building, and no merge, no change to `caffe-dev` and no preview, until the owner says so in your session. D116 (the PM works on its own, merges on green checks and passing flows) holds again when they lift the pause.

**What the owner's phone and the test database have now**
- `main` at `62791e4` in code, sent as preview update group `490671ab-342c-4c84-979d-69d96e807f8f`. `caffe-dev` has every database change up to `20261224170000`. Nobody has tried this version on a phone.
- Test accounts: `+923000000002` is an organiser of one sample community and has history; `+923000000001` is the owner of Grove Coffee. Every staff PIN is 0000.
- Delete account keeps a full copy and can be undone with `private.restore_account(id)` in the SQL editor (`supabase/README.md`). Copies are kept for good (D114).

**What waits to be merged: one pull request, [#207](https://github.com/MZYXPLX/caffe/pull/207)** (`m13-small-screens`), which holds all of these:

| Pull request | What it is |
|---|---|
| [#201](https://github.com/MZYXPLX/caffe/pull/201) | The web page for deleting an account (`web/delete-account/`), and the app's words that a copy is kept |
| [#202](https://github.com/MZYXPLX/caffe/pull/202) | The team's Flags page, 50 added customers a day, hiding a community, café looks in the admin |
| [#205](https://github.com/MZYXPLX/caffe/pull/205) | Person page, photos, blocking and reports: server and admin. Contract: `docs/contracts/people.md` |
| [#206](https://github.com/MZYXPLX/caffe/pull/206) | Person page screens, switched off in the first version |
| #207 itself | Every screen at 360px and with the largest text, and the fixes |

**Its test round is done (23 Dec): 14 of 14 flows passed first try** on `27964b6` in 2,200 s, from a cold start, with the app, admin and database tests green. The head is now `7e2505c`, which adds notes only. PM 10's session is finished and the emulator is stopped.

**Found and left alone, because of the pause (all at the largest text unless it says otherwise)**
- 5.9: the banner for location off is partly behind the café card. 11.2: the switch cuts "Communities". 16.12: the number wraps. 6.1: the terms line wraps unevenly.
- At any text size: scrolled content runs under the phone's clock.
- 10.3 and 10.4 have no tab bar in the first version, but still show it in the whole app (D117).
- The deletion web page, for an only owner or organiser, gives no number to contact.

**Not checked:** at the largest text, 18.4 to 18.10, the season result, five of the seven event button states, "No more numbers today", "This community is not available.", the person page, and the lower half of the pass and the redeem code; the last fixes to the Communities bar and Propose an event were not looked at again. At normal text there was no screen-by-screen look, only the flows. Nothing ran on a real phone. The deletion page was tried in Chrome against a stand-in server only.

Already tried: the seven database changes `20261225100000` to `20261225230000` together on `caffe-dev`, saving nothing. They apply, an account archived and restored gives the same totals, the daily jobs run without errors, and the photo store is private.

**When the owner says to merge**
1. Check that 207 is green at the head that was tested, then merge it with `--match-head-commit`. The other four then show as merged.
2. `supabase db push --dry-run`, then `--yes` (from a checkout of `main`, with a throwaway `SEND_SMS_HOOK_SECRET`; see "Known issues").
3. One preview update (`docs/PREVIEWS.md`).
4. Try a photo upload on `caffe-dev`: uploads, signed links and "nobody lists a folder" have never run against a real photo store.
5. Delete the merged branches; update this page and `MILESTONES.md`.

**Known gaps in what waits**
- Accept and Decline on a person's page (7.15) work on invented data only; the server part belongs to hangouts. Until hangouts exist, everyone else's page says "You cannot open this page".
- The sheet shows or hides your name per community (7.23); the server keeps one answer for all.
- A person you hide cannot be brought back from a list.
- Board 7.21 says reports are answered within 3 days; the app and server say 24 hours (D117). The sheet needs the change.
- Café photos, and adding someone to the team, still need a developer. The new admin pages were never opened in a browser.
- The limit of 50 added customers can be passed by one if two are added at the same moment.

**Not started**
- Hangouts and their chat (J6, J7), switched off in the first version when built.
- A last security review, speed on a cheap phone, launch checks (M13, M14).
- Pushes, crash reports and usage figures. Pushes and photo picking use packages already in the installed build.

**Waiting for the owner**
- To try the preview on a phone; to lift the pause; the word for 207.
- Google Play's rule against "keep it for good" (D114): check with Google or a lawyer. The web page has gaps to fill: developer name, why the copy is kept, days for safety copies.
- Change the hosted test sign-in codes in Supabase and turn the Email provider off. Before real customers: a higher hourly limit for sign-in messages with a captcha, and codes that last 5 minutes or less.
- Accounts and pages: WhatsApp or another way to send codes, the domain, Google Play, Terms and Privacy, hosting for the admin site and the deletion page, a help number.
- Pilot: the area, 3 to 5 cafés, 2 communities, the trademark check.
- `n6b-profile`, an early unmerged branch of three small files, is not needed; deleting it needs their word. So do most of the 71 helper folders in `.claude/worktrees`; look for unsaved files and linked folders first.

**Rules in force:** three helpers at once to the end of 24 Dec 2026 (D104), then one. Four failures of one test or flow, then stop and note it (D106). Nothing heavy beside the emulator. Real café and community names only in the test database, never in this repository (D105). The owner is still asked first about production, a new build or build settings, anything public or paid, and erasing data (D116). Deleting means archiving (D114).

## Next

1. The owner's word on [#207](https://github.com/MZYXPLX/caffe/pull/207), then the five steps above.
2. When the pause is lifted: hangouts server, then their screens; the security review; speed; launch checks.
3. Parts A and B to their exit checks as the owner's accounts arrive (A4, A5, A6, B4, B6 in `MILESTONES.md`).
4. Open question for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`).

## Known issues

**New design**
- **Tests time out on the owner's computer** when several test runs go at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **The design sheet's Motion page** still shows the old follow-the-finger map rule. D95 and `CLAUDE.md` are right.
- **The design sheet and the repo copy match** since 21 Dec 2026: version `1797729891-ea6c` (cyan is back; the pictures in `design/images/` were not redrawn, so boards with XP colour and board 11.1 show the older look), which says Commotion and has a build status board, 1.5. Hangouts, the person page and the other 19 and 20 Dec changes are in Phase 1 (D98) with their rules in `CLAUDE.md`, but no milestone or server plan covers them yet.

**Carried over, still true**
- **A scanned code lasts 30 to 60 seconds** (one window either side). A barista who takes longer sees "That code is out of date" and scans again. Watch in S5 and the pilot (M6).
- **Simulated barista edge cases, untested:** if the phone is locked while the barista waits for the next code, the scan may still go through on the expired pass; with "The phone's own" location the map can jump to the front when two cafés swap places (look again in M7).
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

- **What the app needs from the owner and the brain session, with dates** (D101): `ACCOUNTS.md`, section 5. First needed, for A4 on about 24 Dec 2026: the two approved WhatsApp templates, the token and phone number ID in Supabase secrets, and the domain. The 18 questions and the store-rule questions below wait with J1 to J9.
- **The 18 questions on board 1.4** are settled as defaults (D115, D117); the owner can change any.
- **Store-rule questions for hangouts** are settled as defaults (D117), except the store category.
- **The owner's jobs, started 21 Dec 2026:** the pilot area, 3 to 5 pilot cafés, 2 communities, and the Google Play account, the Meta verification and the trademark check listed below, all moved to now.
- A WhatsApp number for help (7.10) before production.
- Trademark check of "Commotion" by a lawyer before launch, and the domains in `docs/BRAND-NAME.md`.
- Accounts, step by step in `docs/ACCOUNTS.md`: Google Play Console (needed by M6), Apple Developer (later), Meta business verification for WhatsApp (needed by M6).
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
