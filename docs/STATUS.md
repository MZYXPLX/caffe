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

**PM 10 started (22 Dec 2026)** from the handover note below. What changed since it was written:
- **A1 is merged** (22 Dec 2026, [PR #93](https://github.com/MZYXPLX/caffe/pull/93), on the owner's word "Merge A1", every check green at `c75d9a3`). The app's first real data source is in `main`.
- **A2 is merged** (22 Dec 2026, [PR #113](https://github.com/MZYXPLX/caffe/pull/113), on the owner's word "Merge A2", every check green at `8572c99`): redeem by scanning, no digits. Tap-through six of six on `2789f87` with a real `node_modules`. About 102,000 tokens in all (Sonnet). After it the PM merged `main` into C2 (`d8cc041`), C3 (`aad6a9e`) and C4 (`7db0a54`); their checks are rerunning.
- **C2's server half** ([PR #108](https://github.com/MZYXPLX/caffe/pull/108)): `main` merged in by the PM after each merge to `main` (both sections of `supabase/README.md` kept), head `0b74b8e`. About 127,000 tokens (Opus). **Waits for the owner's word.**
- **A linked `app/node_modules` very likely makes a tap-through test the wrong screens.** A2's helper saw the old redeem screen (with digits) in a run from a worktree whose `app/node_modules` was a junction; a real copy and a fresh install fixed it. Not yet tested on its own. The PM's reading of `e2e/run.mjs`: a stale install alone cannot do it (the run reinstalls whenever the key of `HEAD:app` changes), but the bundler follows the junction to the real folder, so the screens come from the checkout the junction points to (this PM's worktree); and a wrong APK then stays cached in that worktree's `e2e/.out/apk/` under the same key. A1's own runs used a junction (checked: its fix worktree has one), so they prove little; A2's six of six, with a real copy on top of A1 and `main` (`2789f87`; nothing under `app/` or `e2e/` differs from the head), is what stands for A1. Until a small job makes the run refuse a linked `node_modules` and prove what it tested: a helper that uses the emulator makes a real copy with `robocopy` (no `npm install`), in a fresh worktree, and deletes it at the end. A junction is still fine for type check, lint and unit tests. Flow 01 once hit its scroll time limit on the Preview page; watch for it.
- **The counter screen for events, part two** (`b2-counter-events`): briefed and running on Sonnet with the emulator: `main` merged in, a new flow `07-counter-event.yaml` (Juniper: check in with a drink, undo, check in with no drink), seven flows, then the pull request. Flow numbers kept for later: 08 for A3, 09 for B3.
- **C1 sample data is loaded on `caffe-dev`** (22 Dec 2026). The fix by PM 10's helper (Opus, about 113,000 tokens): a 0-drink sample visit no longer uses up an XP check-in or opens a card; each community gets one past event with attendance and XP; the migration is `20261222190000_sample_data.sql`. PM 9 then, on the owner's word ("Do it"), merged [PR #107](https://github.com/MZYXPLX/caffe/pull/107), pushed four migrations (`customer_name_commotion`, `communities_events`, `event_attendance`, `sample_data`), marked the database and ran `load-sample.sql`, seed 1. On it now: 187 users, 38 brands, 43 cafés, 142 staff, 1,129 visits, 451 cards, 102 rewards, 36,370 season XP, 8 communities, 256 members, 21 events, 189 going, 45 attended. Counts were checked, not the rules; CI stands for those. Cafés have no building or colour until C2's server half is merged and pushed; then the loader gets its C2 section and a reload.
- **How to push and load** (from PM 9): `supabase db push` needs no password from this computer; give the command a throwaway `SEND_SMS_HOOK_SECRET` and copy the link state from `C:\Claude Shenanigans\caffe\supabase\.temp` into the worktree's `supabase/.temp`. To load: copy the call file into `supabase/.temp/`, point `sql_paths` in `supabase/config.toml` at it for one command, `supabase db push --include-seed --yes`, then `git checkout supabase/config.toml` and delete the copy. The CLI remembers the file's hash: for a reload run `private.sample_unload()` and load under another file name. Still due on `caffe-dev`: a redeploy of `send-sms` and `staff-add-customer` after the rename.
- **C3 Reviews and ranking, server half** ([PR #114](https://github.com/MZYXPLX/caffe/pull/114), head `76021e7`): done, every check green, 161 new tests, about 185,000 tokens (Opus, 52 minutes). Reviews, café replies, reports, hiding a person, the two team functions, cached scores and ranks, `ranked_cafes`, the burst flag (5 or more new reviews of a café in an hour). Server only, so it **waits for the owner's word**. Not done: the daily `private.refresh_cafe_scores()` is not scheduled (the same scheduler question as C4); C2's functions do not read the scores yet (the changes are listed in the pull request); `sample_unload` must also delete flags by café. Choices made, in the pull request, for the owner to see with the app half: a review shows the writer's full name; editing also needs a visit in the last 30 days; after the team removes a review its writer cannot post there again (no wording for it yet); former staff and staff of the brand's other branches cannot review; reading reviews needs sign-in; a review stays if its visit is undone. Sample reviews on the sample cafés are covered by D105 (invented ratings, test database only).
- **The tap-through guard** (`e2e-real-modules`, from `main`): briefed and running on Sonnet, without the emulator: prove with the bundler alone whether a linked `node_modules` puts another checkout's screens in the bundle, make `e2e/run.mjs` refuse a linked folder, check the bundle's module paths, and add `--fresh`.
- **C4 Leaderboard and seasons, server half** ([PR #115](https://github.com/MZYXPLX/caffe/pull/115), head `bb6db2a`): done, every check green, 102 new tests, about 127,000 tokens (Opus, 36 minutes). `season_board`, `my_past_seasons`, `season_result_to_open`, `mark_season_result_seen`, `set_hidden_from_boards`, `close_ended_seasons`, a frozen `season_results` table; how XP is earned is unchanged. Server only, so it **waits for the owner's word**. **Two things for the owner before its app half:** (1) a hidden person: the PM's brief left them off everybody else's board with no place, but board 11.1 and the app's types show them in place as "A Commotion member"; switching changes the ranking function, the frozen results and their tests. (2) Nothing closes a season yet: `close_ended_seasons()` needs a daily schedule (the helper suggests 00:15 in Lahore; `pg_cron` is a new extension, not added), and until then 11.6 never opens. Also chosen: a person with no XP sees the last 49 places; a season closes 10 minutes after the month ends (the undo window). Left: more sample data (100 or more people, a finished season), in the pull request's notes.
- **C5 Challenges, server half** (`c5-challenges-server`, from `main`): briefed and running on Opus. Migration `20261222230000_challenges.sql`, test 19. Progress is written inside the visit transaction; the loader's `private.sample_visit` will need the same later.
- **Next in line:** A3 part two (A2 is merged; it waits for the emulator and a free helper), then B3 part two; C2's app half after A3; the loader's sections for C2 to C5 once they are in `main`.

**The owner's instructions of 22 Dec 2026, evening:**
1. D105 is confirmed; the rule in `CLAUDE.md` ("Working with the project owner") now carries the exception and its limits: test builds only, never production, never in this repo, never in anything public.
2. The "Sample data" mark is a job of its own (C1b in `MILESTONES.md`), finished before the first preview update that shows real names.
3. After [PR #121](https://github.com/MZYXPLX/caffe/pull/121) (the tap-through guard) is merged, run all six flows again on `main`.
4. Send a preview update tonight once A3 and B3 are in. With the mark first (2), since that update shows real names. Before sending, make sure the test number the owner signs in with has a card, a reward and a community in the sample world.
- **Order for tonight:** the counter flow (running) frees the emulator; A3 part two, its merge; B3 part two, its merge; the mark; the guard's merge and six flows on `main`; the preview update. Each code merge still needs the owner's word by number.

**Handover, PM 9 to PM 10 (22 Dec 2026):** PM 9's steps reached about 150,000 tokens each, so it handed over on the owner's standing word (D104). PM 9 ran one long day. Read this note, then D104 and D105.

**The rules in force**
- **Three helpers at once** to the end of 24 Dec 2026 (D104), own worktrees, never the same files, one emulator in turn; Opus for server logic and real data, Sonnet for set-up and scripts; two failed jobs in a row means stop and report.
- **The full app on the server (D105):** the owner wants the test build to read every screen from the server, with real Lahore cafés and communities by name and place and invented people, ratings and XP in the test database, "as close to a real app as possible". The jobs are Part C in `MILESTONES.md`, run beside Parts A and B. Test database and test builds only; nothing real goes in this public repository.
- **Four failures, then stop (D106, 22 Dec 2026):** a flow or test that has failed four times in a job is left failing and noted; the owner looks at it before any fix. Its pull request waits for that. None so far.
- **Merging:** auto mode blocks `gh pr merge` on a code pull request unless the owner has said to merge that one in the session, even with green checks and a passing tap-through (D103 is not enough for it). Ask for each one by number. Records-only pull requests merge without that. B1 and B2 were merged on the owner's word.

**Every job, where it stands**

| Job | Branch, pull request | State and next step |
|---|---|---|
| A1 Real code, wallet and card | `a1-live-card`, [PR #93](https://github.com/MZYXPLX/caffe/pull/93), head `22a61ce` | Tap-through passed six of six twice on `c868653`; since then only `main` was merged in (B2's server files, types, docs). Checks were rerunning. **Waits for the owner's word to merge.** Fix cost about 58,000 tokens (Sonnet). |
| A2 Redeem by scanning | `a2-redeem-scan`, no pull request yet | Part one pushed (`b8354fb`, about 65,000 tokens, Sonnet). Part two (merge, flow 05 proving no digits show, tap-through, pull request) was with its helper at handover: look at the branch and the open pull requests. If nothing new is pushed, give part two to a fresh Sonnet helper. |
| A3 First-version shell | `a3-first-shell`, from A2, head `3555d5c` | Part one done (about 190,000 tokens, Opus). Switch in `app/src/lib/firstVersion.ts`, always on in production, a "First version" choice on the Preview screen. Part two after A2 merges: merge `main`, a new flow (Preview, First version, Home, ticket, wallet, card, code), and a fix so that with location off a scan at another branch of a chain still shows the success screen. The Preview page is longer again: check flows 03 to 06 still scroll it. |
| B1 Communities server | merged, [PR #100](https://github.com/MZYXPLX/caffe/pull/100) | About 136,000 tokens (Opus). Not on `caffe-dev`. |
| B2 Attendance, server half | merged, [PR #104](https://github.com/MZYXPLX/caffe/pull/104) | About 138,000 tokens (Opus). Not on `caffe-dev`. |
| B2 Counter screen for events | `b2-counter-events`, from `main`, head `26e6a0b` | Part one done (about 132,000 tokens, Opus): boards 17.2 to 17.4 on the real `staff_scan`. Part two: a flow in the simulated world (Juniper: check in with a drink, the Event row, undo, check in without a drink), then the pull request. Not from a board, for the owner to judge: the choice between two events, the Event row on the done screen, check-in wording on last-visit and undo. |
| B3 Communities on real data | `b3-communities-live`, from A3 with `main`, head `aa65708` | Part one done (about 191,000 tokens, Opus): `app/src/data/live/communities.ts`, Communities as the second tab in the first-version shape (`COMMUNITIES_TAB`), so the tab bar shows and the owner's tab bar question is no longer needed. Part two after A3: merge `main`, a flow (Communities, community, Join, event, Going, the name question, Cancel, Leave), the pull request. |
| C1 Sample data | `c1-sample-data`, [PR #107](https://github.com/MZYXPLX/caffe/pull/107), head `8de00c5` | The list (40 cafés, 8 communities, five marked doubtful) and the ready call file `load-sample.sql` are in `C:\Claude Shenanigans\commotion-sample-data\`, outside the repository (about 160,000 tokens, Sonnet). The loader is built, CI green, 799 tests (about 160,000 tokens, Opus): `private.sample_load`, `private.sample_unload`, guarded by a row in `private.test_database`. **It conflicts with `main` now** (session log, README): merge `main` in, and check `private.sample_visit` still matches `record_visit_core` after B2. Then it **waits for the owner's word** to merge and load. Follow-ups: set `building`, `paint` and `live_at` per café (C2), add attendance (B2). |
| C2 Explore, server half | `c2-explore-server`, [PR #108](https://github.com/MZYXPLX/caffe/pull/108), head `ad12bb2` | Done, database checks green, 53 new tests (Opus; tokens not yet measured). `explore_cafes`, `search_cafes`, `cafe_page`; `cafes` gains `building`, `paint`, `look_changed_at`, `live_at`, `short_name`, `description`, `phone`. Server only, so it **waits for the owner's word** to merge. Then the app half (`app/src/data/live/explore.ts`, one line in `source.ts`), after A1 to A3 are merged; it must use `reward_ready`, not `punches >= slots`. |

**Order from here:** on the owner's word merge A1; then A2 part two and merge; A3 part two; B3 part two; the counter flow; C2's app half; then C3 onward (`MILESTONES.md`, Part C). One emulator: tap-through runs go one at a time, about 9 minutes each.

**Waiting on the owner**
- The word to merge, one at a time: C2's server half ([PR #108](https://github.com/MZYXPLX/caffe/pull/108)), then C3's ([PR #114](https://github.com/MZYXPLX/caffe/pull/114)), then C4's ([PR #115](https://github.com/MZYXPLX/caffe/pull/115)). A1 and A2 are merged.
- The test database: done on 22 Dec 2026, see PM 10's note above.
- The word to merge C2's server half ([PR #108](https://github.com/MZYXPLX/caffe/pull/108)).
- A preview update, when there is a batch to judge: none was published today.

**Gaps found today that no job covers yet**
- The app cannot load a community's photos or mark from the server (B3 shows placeholders and initials).
- `staff_scan` sends no head counts, places left or perk, and does not say an event needs approval.
- `counter_staff` does not send the café's short name and look; a started card does not keep its slot count when the café changes it.
- "Manage café" has no way in from the app (C7). The host café's staff cannot be scanned at their own café at all, so they are never marked as attending.
- Sample phone numbers start +92 399; nobody checked the regulator's list.
- Still open from before: on a 360 dp phone the keyboard covers "Send code" on sign-in (likely `FormScreen.tsx`); the flows use `hideKeyboard`.

**What PM 9 learned**
- **A helper's worktree is removed when it finishes with nothing committed.** Files kept out of git there are lost: PM 9 lost the first sample list this way. Anything that must stay goes outside the worktrees.
- **A helper gets one report.** If it hands back early, its real report never arrives: read its branch and pull request, or message it.
- **Helpers of an ended PM cannot be messaged.** Continue their work from the pushed branches with fresh helpers.
- **The session log conflicts on every merge.** `docs/SESSIONS.md merge=union` is set in this repository's local `info/attributes` (not committed), so a local `git merge origin/main` keeps both sides by itself. GitHub does not do this, so a branch still needs `main` merged in before its pull request can merge.
- **Server-only jobs test in CI:** Docker is not running here. `node e2e/run.mjs --help` starts a full run; do not use it.
- **Stacked branches worked:** A2 on A1, A3 on A2, B3 on A3, each as "part one" (code and unit tests), with the flow and pull request as "part two" once the one below is merged.
- Helpers linked `app/node_modules` by a junction to `.claude/worktrees/project-status-review-37db06/app/node_modules`; that folder must stay. **Not for a tap-through** (see PM 10's note above): a run from a linked folder may test another checkout's screens. Leftover helper folders under `.claude/worktrees/` can go with the owner's OK; remove a junction with `rmdir` first.


**A1, as built (21 Dec 2026):** job A1, the customer's real code, wallet and card (`a1-live-card`), built by a helper on Opus on 21 Dec 2026: [PR #93](https://github.com/MZYXPLX/caffe/pull/93), open (its state is in the handover note above); preview update group `46d118b9-2030-487f-b364-96c782927daf`. Lint, type check and tests passed; the Android build checks were still running when this was written. About 234,000 tokens: 145,000 for the build and 90,000 for a first attempt that was stopped before writing code, because a helper cannot write in another session's folder (start helpers with their own worktree). Known limits of A1, in the pull request: no barista names on the card history (customers cannot read the staff table), no walk time or Route on the real card, the reward's name is read from the reward text, and the real code is reached from buttons on the preview screen until A3 gives Home real data. A production build now reads the real wallet, card and code instead of nothing. The owner answered the four questions and re-set the estimate to helper jobs in real days (D101): Part A is A1 to A6, about 5 working days; Part B is B1 to B6, about 4.5 (`MILESTONES.md`, "First usable version"). The PM builds the app only; what it needs from the owner and the brain session is in `ACCOUNTS.md`, section 5.

**Checking (D102, 21 Dec 2026):** the owner chose a new way of checking: an Android emulator on their laptop and a scripted tap-through for each flow, run by a helper after every job; the owner judges batches on their phone. The owner said go on 22 Dec 2026, with conditions (D103). The set-up runs as its own session on Sonnet, started by the PM that day: first the emulator and the sign-in flow, then the other five flows; it stops and reports at 450,000 tokens if the app is not running. It finished and was merged on 22 Dec 2026 (see the handover note above). A1's [PR #93](https://github.com/MZYXPLX/caffe/pull/93) stays open. For a check on two phones against the test server: `+923000000001` is the owner of Grove Coffee there, so it sets up the counter phone; the customer uses `+923000000002` or `+923000000003`.

PM 7 ran 19 to 20 Dec 2026 and handed over; a fresh PM starts from the repo. Last jobs: N8 leaderboard and challenges merged 20 Dec 2026 ([PR #53](https://github.com/MZYXPLX/caffe/pull/53)) on the owner's word after the phone check, main merged in, checks green; records clean-up merged 20 Dec 2026 ([PR #80](https://github.com/MZYXPLX/caffe/pull/80)): old prompts and M1 to M2 screenshots moved to `archive/`, `BUILD-BRIEFS.md` reworded for D96, root `.ignore` skips `archive/`. The narrow helper `builder` works: first used for PR #80, on Sonnet, about 36,000 tokens in 13 steps. PM 7's session used about 4.4M tokens in all; PM 6's about 1.5M for PR #68 without a helper. PM 8 started 20 Dec 2026. Map challenge colours merged 20 Dec 2026 ([PR #70](https://github.com/MZYXPLX/caffe/pull/70)) on the owner's word after the phone check: a `builder` helper on Sonnet merged main in (one test file clashed), about 32,000 tokens, checks green. The Going fix merged 21 Dec 2026 ([PR #86](https://github.com/MZYXPLX/caffe/pull/86)) on the owner's word after the phone check: a `builder` helper on Sonnet, about 46,000 tokens, checks green. Going shows on the community page's next-event card to a member or organiser who has not answered, when the event is open to all, still to come and has places left. The 19 and 20 Dec changes are decided (D98), so nothing waits on that. Next job: the owner chooses; cyan is back for XP (D97 changed 21 Dec 2026, the app never left cyan), so no theme job; the sheet copy was brought up to the live version by a helper on Sonnet, about 114,000 tokens ([PR #88](https://github.com/MZYXPLX/caffe/pull/88)). The owner approved the build order to launch on 21 Dec 2026 (D99): J1 to J9 in `MILESTONES.md`, briefs and the list of changed boards in `BUILD-BRIEFS.md`, the owner's own jobs beside it, and M11b for the hangouts and person page server (PM's estimate 6 to 8 weeks for one developer). The same day the owner paused J1 to J9 (D100): the first goal is a version real cafés and organisers can use, Part A for cafés and Part B for organisers, in `MILESTONES.md` under "First usable version". The PM's estimate is about 4 to 5 weeks for A and 3 to 4 for B, for one developer, from a read-only survey of the code by a helper on Sonnet.

Open work, all paused:

| What | Branch | State |
|---|---|---|
| N6b Profile and notifications | `n6b-profile`, no PR | WIP, barely begun: three files of data types |

## Next

1. The order in the handover note above: Part A and Part B to their exit checks, with Part C (D105) beside them (`MILESTONES.md`, briefs in `BUILD-BRIEFS.md`). J1 to J9 (D99) are paused.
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
