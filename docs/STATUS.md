# Status

Last updated: 10 Dec 2026

Keep this page short and true. Only the PM session edits it; workers log their work in `SESSIONS.md`.

## Where we are

- **Phase:** Phase 1 planning and design are done. No app code exists yet.
- **Current milestone:** M0 Setup and decisions, in progress (M0a in review).
- **Scope:** punch cards, café rankings, leaderboard, and communities with events. See `CLAUDE.md`.

## Current task

| Task | Branch | Prompt issued | State |
|---|---|---|---|
| M0a: Expo app scaffold and CI building a debug Android APK | `m0a-app-scaffold` ([PR #1](https://github.com/MZYXPLX/caffe/pull/1)) | 9 Dec 2026 | in review |

States: prompted, in review, accepted, rejected.

## Done

- Product scope, rules and architecture written up in `CLAUDE.md` and `spec/index.html`.
- Design canvas "Caffe app design" covers every Phase 1 screen, including communities and events. Snapshot in `design/canvas/`.
- Build spec rebuilt to match the canvas, with the full communities flow.
- 16-milestone plan, about 25 weeks.

## Next

1. Owner reviews the remaining defaults in `DECISIONS.md`, starting with D20 (SMS provider, needed for M0b accounts and M2 sign-in). D21 is confirmed.
2. Fix the canvas loose ends listed below in Claude Design, then re-export `design/canvas/`.
3. M0a (in progress): app scaffold and CI. Then M0b: owner creates accounts (Apple, Google Play, Expo, Supabase, SMS); wire EAS and Supabase environments; install on a test phone to pass the M0 exit check.

## Known issues

- **Bingo remnants in the canvas.** Bingo rows were removed from Phase 1, but "bingo" still appears in `Components`, `MapKit`, `Notifications`, `RewardReady`, `SignInWelcome` and `StaffScanResult`. Build from the rules, not those strings.
- **Drinks per scan.** The canvas staff stepper goes to 10; the rule is 6. See `DECISIONS.md`.
- **Hard-coded colour.** `CafeSheet.dc.html` uses `#F2B66D` directly instead of the caution token.
- **Example data.** The community board on the canvas lists Margin Notes events at Grove Coffee and Oakline, while its page says it meets at Juniper. Invented data only; no rule is affected.
- **File name.** The people leaderboard board is stored as `Club.dc.html`. The name is internal; "club" must not appear in app copy.

## Risks

Keep this to the few risks that could change the plan. If one does, record the response in `DECISIONS.md` and remove it here.

- **SMS delivery and cost.** Sign-in and counter invites depend on OTP SMS reaching Pakistani numbers quickly and cheaply. Provider not chosen yet (D20).
- **Café adoption at the counter.** The loyalty loop only works if baristas scan most orders during busy hours. The pilot (M6) tests this.
- **Organiser follow-through.** Communities are the main draw; launch needs 8 or more running at least one event a month.

## Blocked on the owner

- Adding collaborators to the GitHub repo.
- Whether to delete the unused "CafeXP" canvas and the empty "Kaafi Design System" artifact on claude.ai.
