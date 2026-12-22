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

**PM 10 carries on (22 Dec 2026, late):** the owner chose to run the "PM 11" work in PM 10's session ("Do this task here"), so there is no PM 11 yet and the note below is still the handover note for whoever comes next. PM 10's steps are heavy: the next quiet point is a real handover. Running now, three helpers:
- **The server chain:** done, about 49,000 tokens (Sonnet, 28 minutes, two CI rounds). 114 at `4ad68d4`, 115 at `6d5090f`, 120 at `e0475e5`, every check green, each holding the one before; `supabase/seed.sql` kept both sides, no job's SQL or tests changed. **Waits for the owner's word**, in the order 114, 115, 120, then 142 after one update.
- **The counter screen for events** ([PR #126](https://github.com/MZYXPLX/caffe/pull/126), head `87d539a`): up to date with `main`, 7 checks green, about 46,000 tokens (Sonnet). Tap-through on the merge commit `7fae8cf`: 9 of 9 in 1,365 s, first run, no failures (01 74 s, 02 32 s, 03 132 s, 04 110 s, 05 226 s, 06 207 s, 07 108 s, 08 156 s, 09 151 s); the head differs from it only in `docs/SESSIONS.md`. No conflict in app code. **Waits for the owner's word.**
- **Looks for the sample cafés** ([PR #142](https://github.com/MZYXPLX/caffe/pull/142), head `93b3ebe`): done, checks green on the first push, 31 checks in test 23, about 107,000 tokens (Opus, 9 minutes). `private.sample_dress_cafes(seed)` sets building, paint and `live_at` on the loader's cafés only; `sample_load` calls it last. After the merge and a push, on the owner's word: `select private.sample_dress_cafes(1);` (keeps the test account's history; a second call changes 0). Choices made: cafés of one brand each get their own look; `short_name` is the list's brand only where the name is the brand plus more and the brand has one café in that area; dates count from the moment of loading, so "new" cafés stop being new as the world ages; calling it again puts the sample look back over an owner's change. **Waits for the owner's word.**
- **C2's app half** ([PR #144](https://github.com/MZYXPLX/caffe/pull/144), head `98ae8de`): done, checks green, about 182,000 tokens (Opus, 34 minutes). `app/src/data/live/explore.ts` answers `explore`, `rankedCafes`, `searchCafes` and `cafePage` from the three server reads, with `reward_ready`. Tap-through on `98ae8de`: 8 of 8 in 1,047 s, first run. Never run against a real server or on a phone. Its questions: the map shows every live café in the city, nearest first (a distance limit?); location off orders by name under "Lahore" until there are ranks; Home, Wallet and Communities still make a café's look from its id (a fix job once 142 is in). **Waits for the owner's word.**
- **Started 22 Dec, late, both stacked on unmerged server halves (Opus, the emulator in turn):** C3's app half (`c3-reviews-live`, from `c3-reviews-server`: `app/src/data/live/reviews.ts`) and C5's app half (`c5-challenges-live`, from `c5-challenges-server`: `app/src/data/live/challenges.ts`). Each keeps to its own file and lists under "To join after 144" what joins with Explore. C4's app half waits for the owner's answer on a hidden person.
- **All six merged on the owner's word ("Merge all six"), 22 Dec, each green at its head:** #114 C3 server (`5919e73`), #115 C4 server (`6e99461`), #120 C5 server (`0c1bf70`), #142 sample looks (`c8fbcff`), #144 Explore on real data (`dad839d`), #126 the counter screen for events (`e8616d8`). Lines above that say these wait for the owner's word are out of date. The nine flows have **not** been run on `main` at `e8616d8` yet (the emulator is with the helpers): run them when it is free.
- **`caffe-dev` updated on the owner's word ("Yes, do it"), 22 Dec:** `supabase db push --include-all` applied `20261222210000_reviews_ranking`, `20261222220000_leaderboard_seasons`, `20261222230000_challenges` and `20261222260000_sample_cafe_looks`, so it now has every migration in `main`. `select private.sample_dress_cafes(1);` changed 40 of 40 sample cafés (5 new, 3 short names); all eight buildings and six paints are in use across 43 live cafés. Checked after: the test account still has 6 cards, 19 visits and 550 XP; 142 PINs are still 0000.
- **Empty on `caffe-dev`: reviews (0) and challenges (0).** Every café will show "New" and there are no challenges until the loader has its reviews, finished season and challenges sections: one Opus job, server only, to start when a helper slot is free (with PINs at 0000 on load).
- **The loading fix is merged and in a new preview update** (the owner, 22 Dec: "Merge the loading fix when green and send the preview"). [PR #152](https://github.com/MZYXPLX/caffe/pull/152), head `02037ae`, merged as `f2d7eb7`, about 168,000 tokens (Opus). Two checks green, tap-through 9 of 9 in 1,182 s on the head, which held all of `main`. In its test, 30 seconds of Home and Explore went from 1,100 requests to 16. Not yet seen on a phone with the real server. Left out on purpose: the Communities round trips listed in the pull request.
- **Preview update sent 22 Dec, late:** update group `35a255c8-c56c-4876-951a-97b711b2ba43`, from `main` `f2d7eb7`, runtime `fe1dcd5f`. New since the last one: the loading fix, Explore on real data with the dressed sample cafés, the counter screen for events. Still wrong in it: the leaderboard says "check your connection" because it has no server reads yet (C4's app half).
- **The emulator's saved snapshot `e2e` was hung** (three starts in a row stayed offline; a cold boot took 45 seconds). It was set aside as `e2e-hung-22dec` in `C:\Android\avd\commotion.avd\snapshots`, and the next run saved a new one if it installed the app. If a start hangs again, stop our own leftover `qemu-system` process and move the snapshot aside the same way.
- **Running now:** #148 (reviews) takes in `main`; #147 (challenges) is then stacked on it, and one run of the nine flows covers both, so merge 148 first and 147 straight after, on the owner's word. The loader job (`loader-reviews-season-challenges`, Opus, server only): sample reviews, a finished season, challenges and PINs at 0000, each callable without a reload.
- **Open:** #147 C5's app half and #148 C3's app half, both waiting for their tap-throughs.
- **The owner on the phone, 22 Dec (first look at the preview update):** "Data took a really long time to load the first time", then "All loading is slow and explore is showing nothing".
  - **Slow loading is a fault in the app.** `caffe-dev`'s request log: about 570 requests in the 33 seconds after sign-in, where one Home load is about 9; Home's reads ran 3 to 5 times a second; each answered in about 110 ms. From the code (not reproduced on a phone): `positionIfAllowed` asks Android for the permission even when it is granted, which pauses and resumes the app, the resume reads Home again, and `useData` drops each read a newer one overtakes. Other screens wait behind those requests. **Fix job running** (`fix-slow-loading`, Opus, stacked on `c2-explore-live`): JavaScript only, so a preview update carries it.
  - **Explore shows nothing** because the update of 22 Dec does not have Explore on real data: that is PR #144, waiting for the owner's word.
  - **The leaderboard says "check your connection"** on real data (the owner: "Leaderboard also shows error, says check your connection"). Not the connection: the live source has no season reads yet (C4's app half, not started), and `app/src/app/(tabs)/leaderboard/index.tsx` shows its error for "no data" on People and Communities. C4's app half must give "no season yet" its own state and keep the error for a real failure; check the other screens for the same mix-up.
- **The counter screen helper handed back early** with an empty report while its run went on; PM 10 told it to finish and to write its result into pull request 126.
- **Every staff PIN on `caffe-dev` is 0000** (the owner, 22 Dec: "all pins need to be zeros for testing"): 142 staff at 41 cafés, set with one statement guarded by `public.is_test_database()`, checked. A reload of the sample world gives random PINs again, and the invented world and `supabase/seed.sql` still use their own: **a small job is owed** (the loader sets 0000 in a test database, the seed and the invented world use 0000), best after 142 merges because both replace `private.sample_load`. Never in production: PINs there are set by the team.

**Handover, PM 10 to PM 11 (22 Dec 2026, evening):** PM 10's steps grew heavy after one long session, so it hands over on the owner's standing word (D104). Read this note, then D104, D105 and D106. PM 10 wrote no `docs/SESSIONS.md` entry: any change to that file puts every open pull request out of date, so the next PM adds it once the open ones are merged.

**The rules in force**
- **Three helpers at once** to the end of 24 Dec 2026 (D104), own worktrees, never the same files, one emulator in turn; Opus for server logic and real data, Sonnet for set-up and scripts; two failed jobs in a row means stop and report.
- **The full app on the server (D105, confirmed):** real café and community names with invented people, ratings, reviews, visits and events, in the test database only; never production, never this repository, never anything public; no preview update shows real names without the "Sample data" mark (`CLAUDE.md`, "Working with the project owner").
- **Four failures, then stop (D106):** a flow or test that has failed four times in a job is left failing and noted; the owner looks at it before any fix, and its pull request waits for that.
- **Merging:** auto mode blocks `gh pr merge` on a code pull request unless the owner has said to merge that one, by number, in the PM's own session. Records-only pull requests merge without that. Never look for a way round a refusal.
- **`caffe-dev`:** read or change it only on the owner's word. PM 10 read it once (counts for the test numbers).

**The owner's instructions for tonight (22 Dec 2026)**
1. D105 confirmed and written into `CLAUDE.md`: done.
2. The "Sample data" mark is a job of its own, finished before the first preview update that shows real names: built ([PR #129](https://github.com/MZYXPLX/caffe/pull/129)), not merged.
3. After [PR #121](https://github.com/MZYXPLX/caffe/pull/121) is merged, run all six flows again on `main` (from a checkout with a real `node_modules`: this PM worktree has one; `node e2e/run.mjs` in the background, about 13 minutes with the newer flows).
4. Send a preview update tonight once A3 and B3 are in. Before it: 129 and 133 merged, the migrations of C2, C1b and C1c pushed to `caffe-dev`, `select private.sample_adopt('<the number the owner signs in with>', 1);` run there (the person signs in once first; `+923000000002` exists and is empty; `+923000000001` is the owner of Grove Coffee). Publish from a checkout with a real `node_modules` only (`docs/PREVIEWS.md`).

**Every job, where it stands**

| Job | Pull request, head | State and next step |
|---|---|---|
| A1 Real code, wallet and card | [PR #93](https://github.com/MZYXPLX/caffe/pull/93) | **Merged** 22 Dec on the owner's word. Its own tap-through runs used a linked `node_modules` and prove little; A2's run stands for it. |
| A2 Redeem by scanning | [PR #113](https://github.com/MZYXPLX/caffe/pull/113) | **Merged** 22 Dec on the owner's word. Six of six with a real copy. About 102,000 tokens (Sonnet). |
| A3 First-version shell | [PR #132](https://github.com/MZYXPLX/caffe/pull/132) | **Merged** 22 Dec on the owner's word ("Merge all five"). Seven of seven before the merge chain; part two about 97,000 tokens (Opus), part one about 190,000. Left: a new person with no card and location off has no way to their code; four choices no board covers are in the pull request. |
| B3 Communities on real data | [PR #136](https://github.com/MZYXPLX/caffe/pull/136) | **Merged** 22 Dec on the owner's word. Eight of eight before the merge chain (one earlier run six of eight: Maestro lost `adb` at the start of 04 and 09). Part two about 117,000 tokens (Opus), part one about 191,000. Not tried against the test server. Photos and marks are placeholders; four things for the owner to judge are in the pull request. |
| B2 Counter screen for events | [PR #126](https://github.com/MZYXPLX/caffe/pull/126), `6ebed09` | Done, green, seven of seven on `68053df`. About 125,000 tokens (Sonnet) after 132,000 for part one. **D106:** flow 07 failed four times while being written, before the rule reached the helper, and has passed since; 03, 04 and 06 failed once on one slow run. The owner knows and may want to watch 07 first. **Waits for the owner's word.** |
| Tap-through guard | [PR #121](https://github.com/MZYXPLX/caffe/pull/121) | **Merged** 22 Dec on the owner's word. About 77,000 tokens (Sonnet). Proven: a linked `node_modules` with the shared bundler cache (`%TEMP%\metro-cache`) builds another checkout's screens. `e2e/run.mjs` refuses a linked folder, checks the bundle's module paths, prints its hash, takes `--fresh`. |
| C1 Sample data | [PR #107](https://github.com/MZYXPLX/caffe/pull/107) | **Merged and loaded on `caffe-dev`** by PM 9 (43 cafés, 8 communities, 187 people, 1,129 visits). About 273,000 tokens over two helpers. |
| C1b "Sample data" mark | [PR #129](https://github.com/MZYXPLX/caffe/pull/129) | **Merged** 22 Dec on the owner's word. About 92,000 tokens (Opus). One band across the top of every screen, from the root layout. Nobody had seen it on a screen at the merge: look first at check-in and redeem success, the Explore map and café sheet, the community ask sheets, staff mode. |
| C1c Test account history | [PR #133](https://github.com/MZYXPLX/caffe/pull/133) | **Merged** 22 Dec on the owner's word. 28 tests, about 137,000 tokens (Opus). `private.sample_adopt(phone, seed)` and `private.sample_unadopt(phone)`. A reload or unload clears histories: adopt again after it. Not on `caffe-dev`: running it there needs the owner's word. |
| C2 Explore, server half | [PR #108](https://github.com/MZYXPLX/caffe/pull/108) | **Merged** 22 Dec on the owner's word. About 127,000 tokens (Opus). Not on `caffe-dev`. App half (`app/src/data/live/explore.ts`, `reward_ready` not `punches >= slots`) after A3. |
| C3 Reviews and ranking, server half | [PR #114](https://github.com/MZYXPLX/caffe/pull/114), `1465186` | Done, green, up to date, 161 tests, about 185,000 tokens (Opus) plus 35,000 for the update (Sonnet). Its choices are in the pull request. **Waits for the owner's word.** |
| C4 Leaderboard and seasons, server half | [PR #115](https://github.com/MZYXPLX/caffe/pull/115) | Done, 102 tests, about 127,000 tokens (Opus). **Conflicts with `main`** in the generated types: bring it up to date after C3 merges (a Sonnet helper: merge `main`, take `database.types.ts` from the diff Database CI prints). Then the owner's word. |
| C5 Challenges, server half | [PR #120](https://github.com/MZYXPLX/caffe/pull/120), `034c08b` | Done, green, 108 tests, about 193,000 tokens (Opus). Will need the same update after C3 and C4 merge. Then the owner's word. |

**Order from here:** the five for tonight are merged (121, 129, 133, 132, 136). PM 10 merged them as a chain: each branch got the one before it merged in, so all checks ran at once; the root layout (`app/src/app/_layout.tsx`: the band wraps the navigator, which keeps A3's `screenLayout={gateRootScreen}`) and `app/src/components/communities/parts.tsx` (both imports) were resolved by hand, and **that combination was first tapped through by the run on `main` below**. Next: the flows on `main`; the push to `caffe-dev` and the adopt call (ask first); the preview update. Then 126, C3, C4, C5, each brought up to date first (they conflict with `main` now).

**The flows on `main`, 22 Dec 2026 (the owner's instruction 3):** eight of eight passed in 1,068 s on `dfaa199` (`main` with the five merges; later commits are records only), from the PM worktree with a real `node_modules`: 01 76 s, 02 32 s, 03 135 s, 04 100 s, 05 119 s, 06 134 s, 08 163 s, 09 162 s. The guard's line: "4704 modules, 377 from app/src, all from this checkout". This is the first tap-through of the mark combined with A3 and B3, and the first run of the guard on the emulator. The band itself does not show in these flows (the simulated world), so the owner's phone is still its first look. Also done that evening on the owner's word ("Delete irrelevant branches"): 52 remote and 65 local branches fully merged into `main` were deleted; kept are the open pull requests' branches and `n6b-profile`; 28 local branches remain because old helper worktrees hold them (not checked for unsaved files).

**The preview update of 22 Dec 2026 (the owner's instruction 4): sent.** Update group `092d15cf-dd8d-4e99-b74e-57924aab68b9`, from `main` at `4d21f2f`, published from the PM worktree (real `node_modules`), message "main: first version on real data (A3, B3), Sample data mark". Before it, on the owner's word ("Yes, do it"):
- `supabase db push` put three migrations on `caffe-dev`: `20261222200000_explore`, `20261222240000_test_database_flag`, `20261222250000_sample_adopt`. `public.is_test_database()` answers true there.
- `select private.sample_adopt('+923000000002', 1);` gave that account 19 visits at 6 cafés, 28 drinks, 6 cards, 1 reward ready, 550 XP (rank 58 of 128, in the middle), 2 communities, 1 Going, 1 attendance.
- **For the next push:** C3, C4 and C5 carry migrations `20261222210000` to `20261222230000`, older than `20261222250000` which is now applied, so `supabase db push` will need `--include-all` for them. Check with `--dry-run` first.
- **Not on `caffe-dev`:** a building and colour per sample café (the loader's C2 section is not written), so cafés there have none.
- **For the owner to look at first on the phone:** the "Sample data" band on every screen once "Real data" is on (nobody has seen it); Home, the ticket icon, the wallet with six cards and one reward, a card and its code, in the "First version" shape; Communities as the second tab, with two joined and one Going. Explore, the leaderboard and reviews are not on real data yet.

**Waiting on the owner**
- The word to merge, each once it is up to date again: 126 (counter screen for events), 114 (C3), 115 (C4), 120 (C5).
- Later, before the app halves: how a hidden person shows on other people's board (C4 leaves them off with no place; board 11.1 and the app's types show "A Commotion member" in place); how seasons are closed and café scores refreshed each day (`close_ended_seasons()`, `private.refresh_cafe_scores()`; `pg_cron` is a new extension, not added).

**Jobs not started**
- One loader job once C3, C4 and C5 are in `main`: building, paint and `live_at` per café (C2), sample reviews (C3), 100 or more people and a finished season (C4), sample challenges and `sample_visit` moving them (C5), `sample_unload` deleting flags by café; then a reload and adopt again.
- App halves: C2 after A3, then C3, C4, C5. C6 to C8 as in `MILESTONES.md`.

**What PM 10 learned**
- **How to push and load `caffe-dev`** (from PM 9): `supabase db push` needs no password from this computer; give the command a throwaway `SEND_SMS_HOOK_SECRET` (`v1,whsec_` and 32 random bytes in base64) and copy the link state from `C:\Claude Shenanigans\caffe\supabase\.temp` into the worktree's `supabase/.temp`. To load: copy the call file into `supabase/.temp/`, point `sql_paths` in `supabase/config.toml` at it for one command, `supabase db push --include-seed --yes`, then `git checkout supabase/config.toml` and delete the copy. The CLI remembers the file's hash: for a reload run `private.sample_unload()` and load under another file name. Still due there: a redeploy of `send-sms` and `staff-add-customer` after the rename.
- **Never tap through, or publish, from a linked `node_modules`.** A helper that uses the emulator makes a real copy with `robocopy` from this PM worktree's `app/node_modules` (no `npm install`) and deletes it at the end. A link is fine for type check, lint and unit tests. Past preview updates sent from linked worktrees could have carried the wrong screens; nobody has checked which.
- **A helper cannot check out a branch that an old helper worktree still holds:** tell it to work on another local name and push with `git push origin HEAD:<branch>`.
- **Generated types:** every server job changes `app/src/lib/database.types.ts`; after one merges, the next conflicts there and takes the file from CI's diff (about 35,000 tokens on Sonnet).
- **Helpers sign their commits with the model that ran** (Opus 5.6), not the line in the brief. Harmless.
- **Flows are slower than the README says:** eight flows take about 13 minutes; flow 01 once hit its scroll limit on the Preview page.

**Gaps found today that no job covers yet**
- The app cannot load a community's photos or mark from the server (B3 shows placeholders and initials).
- `staff_scan` sends no head counts, places left or perk, and does not say an event needs approval.
- `counter_staff` does not send the café's short name and look; a started card does not keep its slot count when the café changes it.
- A new person with no card and location off has no way to their code (found in A3).
- "Manage café" has no way in from the app (C7). The host café's staff cannot be scanned at their own café at all, so they are never marked as attending.
- Sample phone numbers start +92 399; nobody checked the regulator's list.
- Still open from before: on a 360 dp phone the keyboard covers "Send code" on sign-in (likely `FormScreen.tsx`); the flows use `hideKeyboard`.

**What PM 9 learned** (still true unless PM 10's list above says otherwise)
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
