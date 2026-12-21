# Status

Last updated: 22 Dec 2026

Keep this page short and true. Only the PM edits it. The page before the redesign is `archive/status-2026-12-17.md`; the parallel build of 17 Dec is in this file's git history and in `SESSIONS.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion (D1); repo, app ids and internal keys keep the old name.
- **The design changed** on 17 Dec 2026 (D64 to D72). Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **In `main` in the new design:** shared parts and café icons (N1), Explore map (N2), café (N3), check in and wallet with check in at an event (N4, 9.4), counter and staff (N5), sign in and Home (N6a), communities and events (N7), café owner 14.1 to 14.9 (N9b, with the fixes of [PR #68](https://github.com/MZYXPLX/caffe/pull/68)), organiser 13.1 to 13.12 (N9a), leaderboard and challenges 11.1 to 11.6 (N8, [PR #53](https://github.com/MZYXPLX/caffe/pull/53), judged on the phone 20 Dec), the map's cyan following the real challenges ([PR #70](https://github.com/MZYXPLX/caffe/pull/70), judged on the phone 20 Dec), Going on the community page ([PR #86](https://github.com/MZYXPLX/caffe/pull/86), judged on the phone 21 Dec). On 18 Dec the owner confirmed on the phone the map's smoothness ([PR #73](https://github.com/MZYXPLX/caffe/pull/73)) and one café per swipe ([PR #74](https://github.com/MZYXPLX/caffe/pull/74), D95). The rest has not been judged on the phone as a whole.
- **Not yet in `main`:** profile and notifications, offline and error states, joining it all up (N6b, N10, N11).
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## How we work now (D96)

Since 18 Dec 2026 there is one PM session: no manager and no worker sessions. Until the end of 24 Dec 2026 it may run up to three helpers at once (D104). Otherwise the PM gives one small job at a time to a helper inside its own session, with a short brief. Each job ends in one pull request and one preview update; the PM merges it when its checks are green and its tap-through on the emulator passes, and the owner judges batches on their Android phone; what they dislike becomes a fix job (D103). A job with no tap-through needs the owner's word. Each job's tokens are measured and told to the owner. Why: the parallel build of 17 Dec used about 864 million tokens in two days and the result fell short of the design.

Every old session (PM 3, N7, N8, N9a, N9b, N6b and the two map trials) is archived, not deleted, and will not be resumed. Their unsaved work was pushed to its branches on 18 Dec.

## Current task

**PM 9, running now (22 Dec 2026):** up to three helpers, each in its own worktree (D104). The handover note below is as PM 8 left it; where the two differ, this is newer.

| Job | Branch | Model | State |
|---|---|---|---|
| B1 Server for communities, one event, Going and Cancel | `b1-communities-server` | Opus | **Merged 22 Dec 2026** ([PR #100](https://github.com/MZYXPLX/caffe/pull/100), `937edba`) on the owner's word, all ten checks green, 730 database tests; server only, so no tap-through. About 136,000 tokens. Whether a name shows is one answer per person (`users.show_name`, `show_name_asked`); `event_shown_going` and `community_shown_members` list only people who show it. Not yet on `caffe-dev`: it needs `supabase db push`. |
| A1 The customer's real code, wallet and card | `a1-live-card`, [PR #93](https://github.com/MZYXPLX/caffe/pull/93) | Opus, fix on Sonnet | **Tap-through passed, not merged.** Head `c868653`, six of six flows on two full runs; the fault was the flow script (the longer Preview screen outran the scroll time limit), fixed in `e2e/flows/common/preview-barista.yaml` with every assertion and tap kept (the PM counted them). The fix cost about 58,000 tokens. After the last merge of `main` (B1's server files and types) only the type check was run again. Auto mode blocked the PM's merge command, so it waits for the owner's word and its two Android build checks. |
| A2 Redeem by scanning | `a2-redeem-scan`, from `a1-live-card` | Sonnet | Part one done (`b8354fb`), about 65,000 tokens. **Part two running** on the emulator since 22 Dec 2026: merge A1 and `main` in, make flow 05 check that no digits show, run all six, open the pull request. |
| A3 The first-version shell | `a3-first-shell`, from `a2-redeem-scan` | Opus | Part one done and pushed (`3555d5c`), about 190,000 tokens; not run on the emulator or the real server. Home reads name, cards and rewards from the server. The switch is `app/src/lib/firstVersion.ts`: always on in production, a "First version" choice on the Preview screen elsewhere. `TAB_BAR_WITH_ONE_TAB` is false (bar hidden) until the owner answers. The bell is hidden; initials open Profile with Sign out. Part two, after A2: a new flow for the shell, and a fix so a scan at another branch of a chain shows the success screen with location off. Known: "Manage café" has no way in (C7). |
| B2 Attendance at the scan, server | `b2-attendance` | Opus | **Merged 22 Dec 2026** ([PR #104](https://github.com/MZYXPLX/caffe/pull/104), `20a37de`) on the owner's word, all checks green, 67 new database tests; server only. About 138,000 tokens. `event_attendance`; `staff_scan` lists the events on now; a four-argument `staff_record_visit` takes an event and 0 drinks (the three-argument call is unchanged); undo takes back attendance and its XP. Choices to look at later, in the pull request: room for a walk-in is capacity less everyone Going less walk-ins scanned; the host café's staff cannot be scanned at their own café at all; a 0-drink first visit still earns the +40. Left: the counter screen, and `supabase db push` to `caffe-dev`. |
| B3 Communities on real data, part one | `b3-communities-live`, from `a3-first-shell` with `main` | Opus | Running since 22 Dec 2026: a live communities source in its own file, the tab, community page and event page, join and leave, Going and Cancel, the one show-name answer; Communities comes back as the second tab in the first-version shape, so the tab bar shows. App code and unit tests; its flow and pull request are part two. |
| C1 Sample data | `c1-sample-data` | Sonnet, then Opus | Step one done: 40 cafés in 35 brands (OpenStreetMap) and 8 communities, five marked doubtful, in `C:\Claude Shenanigans\commotion-sample-data\`, outside the repository; about 160,000 tokens including a second write after the PM lost the first copy. **Step two running** (Opus): `private.sample_load` and `private.sample_unload` build and remove the sample world inside the database, behind a guard that only a hand-marked test database passes. The PM applies it to `caffe-dev` after review. |

Next: A3 part two after A2, on the emulator; the counter screen for events (B2's other half); C2 once A1 to A3 are merged. Waiting on the owner: the word to merge A1, and the word to push B1's and B2's tables to `caffe-dev`. Nothing is published as a preview update without the owner's word.

**The full app on the server (D105, 22 Dec 2026):** the owner wants the test build to read every screen from the server, with real Lahore cafés and communities by name and place and invented ratings, reviews, people and XP, all in the test database, "as close to a real app as possible". Test database and test builds only; nothing real goes in this public repository. The jobs are Part C in `MILESTONES.md`, C1 to C8, about 12 helper days, beside A and B, never more than three helpers at once. Only the wallet, card and code read the database today.

**Handover, PM 8 to PM 9 (22 Dec 2026):** PM 8's steps passed 250,000 tokens each, so it handed over on the owner's standing word (D104). Where things are:

- **The three-day rule (D104)** runs to the end of 24 Dec 2026: up to three helpers at once, own worktrees, never the same files, one emulator in turn; Opus for server logic and real data, Sonnet for set-up and scripts; two failed jobs in a row means stop and report.
- **The emulator tap-through is in `main`** ([PR #97](https://github.com/MZYXPLX/caffe/pull/97), merged 22 Dec 2026): `e2e/`, run with `node e2e/run.mjs`, six flows, about 9 minutes; `--watch` opens a view-only window (scrcpy). Read `e2e/README.md`. Tools are under `C:\Android` (about 12 GB). The set-up took about 300,000 tokens on Sonnet in its own session, deleted afterwards on the owner's word. For a branch that adds no package, a junction to the installed `node_modules` works in place of `npm ci`.
- **A1, [PR #93](https://github.com/MZYXPLX/caffe/pull/93), is open and not merged.** `main` is merged into `a1-live-card` and the flow fixes are pushed (`4b2a6ba`). Five of six flows pass on it. `05-redeem` still fails at the step that scrolls the Preview screen down to "Redeem a reward code that shows": A1 made that screen longer. It looks like the flow script and not the app, but that is not confirmed. Next: a Sonnet helper fixes that flow, runs all six twice, and the PM merges on green checks and six of six (D103). The helper that was doing it stopped when the app quit at about 03:20 on 22 Dec; nothing of its work is unpushed. That helper used about 40,000 tokens before its last stretch, which was not measured.
- **B1, the Part B server job, is not started.** The owner said to start it now, on Opus (`b1-communities-server` in `BUILD-BRIEFS.md` and `MILESTONES.md`).
- **A bug the tap-through found:** on a 360 dp phone the keyboard covers the bottom button on sign-in ("Send code"), likely `FormScreen.tsx`. Not fixed; the flows work round nothing, so check how flow 1 passes before touching it.
- **Waiting on the owner:** for A3, with Home as the only tab, is the tab bar shown with one tab or hidden. Not yet answered.
- **Folders:** helpers link `app/node_modules` by a junction to the copy in `.claude/worktrees/project-status-review-37db06/app/node_modules`, so that folder must stay. Leftover helper folders under `.claude/worktrees/` (`a1-live-card`, `agent-a382651c62a3da4f5`, `agent-a5b38082c9d0d9032`, `n7-going`, `design-sheet-21-dec`) can go with the owner's OK; remove a junction with `rmdir` first, never by deleting through it.

**A1, as built (21 Dec 2026):** job A1, the customer's real code, wallet and card (`a1-live-card`), built by a helper on Opus on 21 Dec 2026: [PR #93](https://github.com/MZYXPLX/caffe/pull/93), open (its state is in the handover note above); preview update group `46d118b9-2030-487f-b364-96c782927daf`. Lint, type check and tests passed; the Android build checks were still running when this was written. About 234,000 tokens: 145,000 for the build and 90,000 for a first attempt that was stopped before writing code, because a helper cannot write in another session's folder (start helpers with their own worktree). Known limits of A1, in the pull request: no barista names on the card history (customers cannot read the staff table), no walk time or Route on the real card, the reward's name is read from the reward text, and the real code is reached from buttons on the preview screen until A3 gives Home real data. A production build now reads the real wallet, card and code instead of nothing. The owner answered the four questions and re-set the estimate to helper jobs in real days (D101): Part A is A1 to A6, about 5 working days; Part B is B1 to B6, about 4.5 (`MILESTONES.md`, "First usable version"). The PM builds the app only; what it needs from the owner and the brain session is in `ACCOUNTS.md`, section 5.

**Checking (D102, 21 Dec 2026):** the owner chose a new way of checking: an Android emulator on their laptop and a scripted tap-through for each flow, run by a helper after every job; the owner judges batches on their phone. The owner said go on 22 Dec 2026, with conditions (D103). The set-up runs as its own session on Sonnet, started by the PM that day: first the emulator and the sign-in flow, then the other five flows; it stops and reports at 450,000 tokens if the app is not running. It finished and was merged on 22 Dec 2026 (see the handover note above). A1's [PR #93](https://github.com/MZYXPLX/caffe/pull/93) stays open. For a check on two phones against the test server: `+923000000001` is the owner of Grove Coffee there, so it sets up the counter phone; the customer uses `+923000000002` or `+923000000003`.

PM 7 ran 19 to 20 Dec 2026 and handed over; a fresh PM starts from the repo. Last jobs: N8 leaderboard and challenges merged 20 Dec 2026 ([PR #53](https://github.com/MZYXPLX/caffe/pull/53)) on the owner's word after the phone check, main merged in, checks green; records clean-up merged 20 Dec 2026 ([PR #80](https://github.com/MZYXPLX/caffe/pull/80)): old prompts and M1 to M2 screenshots moved to `archive/`, `BUILD-BRIEFS.md` reworded for D96, root `.ignore` skips `archive/`. The narrow helper `builder` works: first used for PR #80, on Sonnet, about 36,000 tokens in 13 steps. PM 7's session used about 4.4M tokens in all; PM 6's about 1.5M for PR #68 without a helper. PM 8 started 20 Dec 2026. Map challenge colours merged 20 Dec 2026 ([PR #70](https://github.com/MZYXPLX/caffe/pull/70)) on the owner's word after the phone check: a `builder` helper on Sonnet merged main in (one test file clashed), about 32,000 tokens, checks green. The Going fix merged 21 Dec 2026 ([PR #86](https://github.com/MZYXPLX/caffe/pull/86)) on the owner's word after the phone check: a `builder` helper on Sonnet, about 46,000 tokens, checks green. Going shows on the community page's next-event card to a member or organiser who has not answered, when the event is open to all, still to come and has places left. The 19 and 20 Dec changes are decided (D98), so nothing waits on that. Next job: the owner chooses; cyan is back for XP (D97 changed 21 Dec 2026, the app never left cyan), so no theme job; the sheet copy was brought up to the live version by a helper on Sonnet, about 114,000 tokens ([PR #88](https://github.com/MZYXPLX/caffe/pull/88)). The owner approved the build order to launch on 21 Dec 2026 (D99): J1 to J9 in `MILESTONES.md`, briefs and the list of changed boards in `BUILD-BRIEFS.md`, the owner's own jobs beside it, and M11b for the hangouts and person page server (PM's estimate 6 to 8 weeks for one developer). The same day the owner paused J1 to J9 (D100): the first goal is a version real cafés and organisers can use, Part A for cafés and Part B for organisers, in `MILESTONES.md` under "First usable version". The PM's estimate is about 4 to 5 weeks for A and 3 to 4 for B, for one developer, from a read-only survey of the code by a helper on Sonnet.

Open work, all paused:

| What | Branch | State |
|---|---|---|
| N6b Profile and notifications | `n6b-profile`, no PR | WIP, barely begun: three files of data types |

## Next

1. One job at a time, each checked by the tap-through, batches judged on the phone (D103): first the emulator set-up, then the tap-through on A1 and its merge, then the rest of the first usable version, A1 to A6 then B1 to B6 (D100, D101; list in `MILESTONES.md`, briefs in `BUILD-BRIEFS.md`). J1 to J9 (D99) are paused.
2. **Test build** from `b775f29`, ready 17 Dec 2026 ([build page](https://expo.dev/accounts/mzyxplx/projects/caffe/builds/449496d1-adbd-4798-9c9e-f642ca9b806c)). New screens reach it as preview updates (`docs/PREVIEWS.md`); the last ones carried the map trials of 18 Dec. **Until the owner allows another build, add no native package and do not change `app.config.ts`, the `scripts` in `app/package.json` or `app/.gitignore`.**
3. On `caffe-dev` after the rename: `npx supabase db push`, then redeploy `send-sms` and `staff-add-customer`.
4. Open question for the owner: may events be held outside a café's opening hours (D73 is a default; rule in `app/src/lib/eventHours.ts`).
5. D25 (map walk times, M7) and D26 (café pricing, pilot) can wait until after S5.

## Known issues

**New design**
- **Board 11.1 changed on the sheet** (seen 21 Dec 2026): the people leaderboard now has a line saying how many people are above and below you, then a scrolling list of up to 49 above and 50 below that opens on your row. The app has the earlier 11.1 ([PR #53](https://github.com/MZYXPLX/caffe/pull/53)). The owner says whether to build it.
- **Tests time out on the owner's computer** when several test runs go at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **Café building and colour** are in the app's data layer only. The `cafes` table and the admin need the two fields before M7.
- **The design sheet's Motion page** still shows the old follow-the-finger map rule. D95 and `CLAUDE.md` are right.
- **The design sheet and the repo copy match** since 21 Dec 2026: version `1797729891-ea6c` (cyan is back; the pictures in `design/images/` were not redrawn, so boards with XP colour and board 11.1 show the older look), which says Commotion and has a build status board, 1.5. Hangouts, the person page and the other 19 and 20 Dec changes are in Phase 1 (D98) with their rules in `CLAUDE.md`, but no milestone or server plan covers them yet.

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

- **What the app needs from the owner and the brain session, with dates** (D101): `ACCOUNTS.md`, section 5. First needed, for A4 on about 24 Dec 2026: the two approved WhatsApp templates, the token and phone number ID in Supabase secrets, and the domain. The 18 questions and the store-rule questions below wait with J1 to J9.
- **The 18 questions on board 1.4** (D99): question 11 before J1, questions 1 to 3 before J3, all 18 before J5. Nothing is built on a suggested answer.
- **Store-rule questions for hangouts**, before J6: blocking a person, the terms step, how fast and by whom reports about people are answered, photo checks, the store category and the lowest age (`MILESTONES.md`, M11b).
- **The owner's jobs, started 21 Dec 2026:** the pilot area, 3 to 5 pilot cafés, 2 communities, and the Google Play account, the Meta verification and the trademark check listed below, all moved to now.
- A WhatsApp number for help (7.10) before production.
- Trademark check of "Commotion" by a lawyer before launch, and the domains in `docs/BRAND-NAME.md`.
- Accounts, step by step in `docs/ACCOUNTS.md`: Google Play Console (needed by M6), Apple Developer (later), Meta business verification for WhatsApp (needed by M6).
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
