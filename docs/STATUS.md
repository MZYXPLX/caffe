# Status

Last updated: 12 Dec 2026

Keep this page short and true. Only the PM session edits it; workers log their work in `SESSIONS.md`.

## Where we are

- **Phase:** Phase 1 build has started. The app scaffold (M0a) exists in `app/`, with CI building a debug Android APK.
- **Current milestone:** M0 Setup and decisions, in progress. M0a merged; M0b in review.
- **Scope:** punch cards, café rankings, leaderboard, and communities with events. See `CLAUDE.md`.

## Current task

| Task | Branch | Prompt issued | State |
|---|---|---|---|
| M0b: EAS builds, Supabase dev project, per-environment app ids, install on a test phone | `m0b-eas-supabase` ([PR #2](https://github.com/MZYXPLX/caffe/pull/2)) | 10 Dec 2026 | in review |

States: prompted, in review, accepted, rejected.

## Done

- Product scope, rules and architecture written up in `CLAUDE.md` and `spec/index.html`.
- Design canvas "Caffe app design" covers every Phase 1 screen, including communities and events. Snapshot in `design/canvas/`.
- Build spec rebuilt to match the canvas, with the full communities flow.
- 16-milestone plan, about 25 weeks.
- M0a: Expo app scaffold (SDK 58, TypeScript strict, Expo Router), dev, staging and prod environments, lint, typecheck, tests, and CI that builds a debug APK for arm64-v8a. Accepted 10 Dec 2026.

## Next

1. Defaults needed up to M8 are all confirmed (D20 to D24). Next to settle: D25 (map, M7) and D26 (café pricing, pilot).
2. Fix the canvas loose ends listed below in Claude Design, then re-export `design/canvas/`.
3. M0b: owner creates accounts (Expo, Supabase and Google Play first; Apple and SMS can follow). A worker then wires EAS builds and Supabase environments, gives each environment its own app id, and the owner installs the app on a test phone to pass the M0 exit check.

## Known issues

- **Bingo remnants in the canvas.** Bingo rows were removed from Phase 1, but "bingo" still appears in `Components`, `MapKit`, `Notifications`, `RewardReady`, `SignInWelcome` and `StaffScanResult`. Build from the rules, not those strings.
- **Drinks per scan.** The canvas staff stepper goes to 10; the rule is now up to 20 (D23). Build the stepper to the café limit; update the canvas when it is next edited.
- **Hard-coded colour.** `CafeSheet.dc.html` uses `#F2B66D` directly instead of the caution token.
- **Example data.** The community board on the canvas lists Margin Notes events at Grove Coffee and Oakline, while its page says it meets at Juniper. Invented data only; no rule is affected.
- **File name.** The people leaderboard board is stored as `Club.dc.html`. The name is internal; "club" must not appear in app copy.

- **App id placeholder.** All three environments use `com.caffe.dev`. Set real, per-environment ids in M0b; this needs the domain or brand id from the owner.
- **Expo template leftovers.** `app/AGENTS.md` is Expo template text with em dashes and refers to `app.json`. Delete it in M1 and move its one useful rule (read the versioned Expo docs) into CLAUDE.md. The app icons and splash are still Expo template images; replace before launch.
- **Debug APK is arm64 only.** It will not install on an x86_64 emulator. Kept that way on purpose to stay within CI disk and time.

- **Sign-in copy names SMS.** The canvas and spec sign-in and invite screens say codes and links come "by SMS". With D20 they can arrive by WhatsApp; make the copy channel-neutral when M2 and M5 build those screens.

## Risks

Keep this to the few risks that could change the plan. If one does, record the response in `DECISIONS.md` and remove it here.

- **Code and invite delivery.** Sign-in and counter invites go by WhatsApp first with SMS fallback (D20). WhatsApp Business API needs a verified Meta business account and approved message templates, which can take weeks: the owner should start this before M2.
- **Café adoption at the counter.** The loyalty loop only works if baristas scan most orders during busy hours. The pilot (M6) tests this.
- **Organiser follow-through.** Communities are the main draw; launch needs 8 or more running at least one event a month.

## Blocked on the owner

- Creating the M0b accounts.
- Collaborators: hadihssn invited with write access on 10 Dec 2026. Add others as needed. Main is not protected (needs GitHub Pro; owner chose the free plan), so "only the owner merges" is by agreement: collaborators must not merge.
- Whether to delete the unused "CafeXP" canvas and the empty "Kaafi Design System" artifact on claude.ai.
