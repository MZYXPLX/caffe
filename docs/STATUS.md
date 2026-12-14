# Status

Last updated: 14 Dec 2026

Keep this page short and true. Only the PM session edits it; workers log their work in `SESSIONS.md`.

## Where we are

- **Phase:** Phase 1 build has started. M0 is done: the app is in `app/`, CI builds a debug APK, EAS builds install on a phone, and a Supabase dev project is connected.
- **Current milestone:** M2 done 14 Dec 2026 (owner checked barista unlock, owner turning counter mode off and customer sign-in, on one phone in turn). M3 done 13 Dec 2026. Plan changed 14 Dec 2026 to screens first (D51). S0 phone previews done 14 Dec 2026 (owner saw the first update arrive without a reinstall). Next S1, starting with the sign-in screens, then S2 to S5 (M4 finishes as S2). Target: a running app about two weeks from 13 Dec 2026 (D46). M1 done 12 Dec 2026.
- **Scope:** punch cards, café rankings, leaderboard, and communities with events. See `CLAUDE.md`.

## Current task

| Task | Branch | Prompt issued | State |
|---|---|---|---|
| M1a: tokens, fonts, icons, button, chips, card, input, starter gallery | `m1a-tokens-basics` ([PR #3](https://github.com/MZYXPLX/caffe/pull/3)) | 12 Dec 2026 | accepted, merged 12 Dec 2026 |
| M1b: sheet, tab bar, mini punch row, hut, community mark, QR, stepper, full gallery (M1 exit check) | `m1b-components-gallery` ([PR #5](https://github.com/MZYXPLX/caffe/pull/5)) | 12 Dec 2026 | accepted, merged 12 Dec 2026 |
| M2a: schema for users, devices, brands, cafés, café staff and admins, with row-level security and tests | `m2a-accounts-schema` ([PR #6](https://github.com/MZYXPLX/caffe/pull/6)) | 12 Dec 2026 | accepted, merged 13 Dec 2026 |
| M2b: phone sign-in (WhatsApp first, SMS fallback, test numbers), profile basics, device secret | `m2b-phone-sign-in` ([PR #8](https://github.com/MZYXPLX/caffe/pull/8)) | 13 Dec 2026 | accepted, merged 13 Dec 2026 |
| M2c: admin website (brands, cafés, staff, PINs), then counter phone sign-in with barista PINs | `m2c-admin-counter` ([PR #9](https://github.com/MZYXPLX/caffe/pull/9)) | 13 Dec 2026 | accepted, merged 13 Dec 2026 |
| M3: loyalty backend (visits, punches, cards, rewards, XP, scan, redeem, undo, add customer) | `m3-loyalty-backend` | 14 Dec 2026 | PR #10; accepted, merged 13 Dec 2026 |
| M4: staff mode (scanner, scan result, undo, redeem, add customer; D49 sheet line) | `m4-staff-mode` | 13 Dec 2026 | step 1 built ([PR #11](https://github.com/MZYXPLX/caffe/pull/11), not merged); paused for S0, continues as S2, Sonnet |
| S0: phone previews (over-the-air updates, one preview build, how-to for workers) and the sign-in code countdown | `s0-phone-previews` ([PR #13](https://github.com/MZYXPLX/caffe/pull/13)) | 14 Dec 2026 | accepted, merged 14 Dec 2026; Sonnet |
| S1: customer core screens with invented data, in 7 steps (1 data layer and sign-in, 2 tab bar and Home, 3 Explore map, 4 café sheet and page, 5 list and search, 6 check-in, 7 Wallet and rewards) | `s1-customer-screens` ([PR #15](https://github.com/MZYXPLX/caffe/pull/15)) | 14 Dec 2026 | steps 1 (sign-in screens, animations, coffee cups) and 2 (tab bar and Home) accepted by the owner on the phone 14 Dec; step 3 (Explore map 3a to 3e) built and published 14 Dec (update `7ec10ddf`, branch head `efb94fa`), PM review passed, rejected on the owner's phone 14 Dec (the map jitters on every drag and pinch, see Known issues), map fix paused by the owner; that worker session is completed; step 4 (café sheet and page, 4a to 4f) built 14 Dec on Opus (update `3e8732db`, code commit `253444a`), PM review passed, in review on the owner's phone; that session is completed; step 5 (list and search) waits for the reopened Explore design; step 6 (check-in, 7a to 7c, with the Motion board on React Native Animated and no-op haptics until the new build) built 15 Dec on Opus (update `84560505`, code commit `3e9d627`), PM review passed and CI green, accepted by the owner on the phone 15 Dec; that session is completed; the owner chose check-in and Wallet before the new test build; step 7 (Wallet and rewards, 8a to 8d) built 15 Dec on Opus (code commit `a4d4653`, CI green), PM review passed except Route: sent back 15 Dec so that Route opens Google Maps on the card, café sheet and café page (D57); step 8 "fix the map" (owner, 15 Dec) prompted 15 Dec on Opus, running alongside the end of step 7 on separate files first: native packages (Reanimated, Gesture Handler, haptics, brightness, location, camera), the motion kit on the UI thread, then Explore rebuilt as the scroll-up map (D57) with the sheet at peek and full, and one new preview build for the owner to install; then step 5 (list and search); with reward wording from D48 in place of the boards' "Grove only" lines and the read-out redeem code built as drawn but flagged (no server support yet); steps 4 to 7 each go to a new session (owner, 14 Dec); steps 1 to 3 Sonnet, steps 4 to 7 Opus (owner, 14 Dec) |

| Design: Explore as a street with Show all (D57) and a full motion system (D56), from `design/prompts/street-and-motion.md` | `design-street-motion` | 14 Dec 2026 | accepted, merged 14 Dec 2026 ([PR #18](https://github.com/MZYXPLX/caffe/pull/18)); canvas `1797269036-edbe`; the owner chose the flat street look; the owner then replaced the street with the scroll-up map in the same designer session (D57 rewritten 15 Dec; D58 and D59 folded into it); the redraw (3a, 3b, 3d to 3f, C1a to C1c, 4a to 4f) merged 15 Dec on [PR #19](https://github.com/MZYXPLX/caffe/pull/19), canvas `1797281360-f973`; the owner then took the designer's UX fixes except a button on the card (no headline, wrong-way hint, swipe the card up for the full page), merged on [PR #20](https://github.com/MZYXPLX/caffe/pull/20), canvas `1797283057-feec`; designer session completed |
States: prompted, in review, accepted, rejected.

## Done

- Product scope, rules and architecture written up in `CLAUDE.md` and `spec/index.html`.
- Design canvas "Caffe app design" covers every Phase 1 screen, including communities and events. Snapshot in `design/canvas/`.
- Build spec rebuilt to match the canvas, with the full communities flow.
- 16-milestone plan, about 25 weeks.
- M0a: Expo app scaffold (SDK 58, TypeScript strict, Expo Router), dev, staging and prod environments, lint, typecheck, tests, and CI that builds a debug APK for arm64-v8a. Accepted 10 Dec 2026.
- M0b: per-environment app ids, EAS project and build profiles, Supabase `caffe-dev` (Mumbai) with PostGIS, Supabase client and a dev and staging status line. Owner installed the staging build and saw "server reachable". Accepted and merged 12 Dec 2026. **M0 done.**
- M1a: colour, spacing and type tokens, Lora and Atkinson fonts, Lucide icons, button, chip, card and input, and a starter gallery at `/gallery` (dev and staging only). Canvas re-exported (version `1797029525-7739`) and design rules matched to it (D43). Accepted and merged 12 Dec 2026, with a follow-up ([PR #4](https://github.com/MZYXPLX/caffe/pull/4): type sizes 18, 22, 24 and accent card borders) merged the same day.
- M1b: sheet, tab bar and staff band, mini punch row, Skia hut, community mark, QR with timer, drinks stepper, full gallery. CI Android build fixed for Skia (swap, capped Gradle and CMake). Owner checked the gallery on a phone at the largest font: minor UI points, to fix later. Accepted and merged 12 Dec 2026. **M1 done.**
- M2a: tables for users, devices (check-in secret in a private table), brands, cafés (PostGIS), café staff (owner and barista, PIN-only baristas, hashed PINs, D44) and admins, row-level security on every table, 177 pgTAP tests and a database CI job. Map and live cafés readable before sign-in (D45). Accepted and merged 13 Dec 2026; migrations pushed to `caffe-dev` the same day. Invented seed (Grove Coffee, Juniper, Oakline, Grove staff with the local PINs) added to `caffe-dev` on 14 Dec; test number +92 300 0000001 is the Grove owner and an admin.
- M2b: phone sign-in (WhatsApp first, SMS fallback placeholder), code screen, profile basics, device secret (`register_device`, `revoke_device`), sign-in gate (D45). Merged 13 Dec 2026. On `caffe-dev`: migration pushed, `send-sms` deployed, Send SMS hook on, test numbers +92 300 0000001 to 0000003 work end to end. Real numbers fail until WhatsApp is configured (owner: Meta test number, template `caffe_sign_in_code`, then the PM sets the two WhatsApp secrets). No SMS gateway chosen yet (Eocean and Veevo Tech suggested, unchecked).
- M3: loyalty backend. Visits, punch and XP ledgers with cached totals, cards, rewards (redeemable at any café of the brand, D48), seasons and flags; check-in pass check (TOTP, 30 s, one window either side); `staff_scan`, `staff_record_visit`, `staff_redeem_reward`, `staff_undo_visit` (10 minutes, full reversal) and the `staff-add-customer` edge function (add by +92 number, invite by WhatsApp then SMS). 592 pgTAP and 31 Deno tests. Merged 13 Dec 2026; migrations and functions on `caffe-dev` the same day. **M3 done.**
- Canvas re-exported (version `1797186156-019f`): counter phone boards, staff error states, owner profile and the fixes from `design/prompts/counter-phone-screens.md`. Action colour changed to burgundy (D50). Merged 13 Dec 2026 ([PR #12](https://github.com/MZYXPLX/caffe/pull/12)).
- Plan changed to screens first (D51) with phone previews (D52), 14 Dec 2026: S0 to S5 in `MILESTONES.md`.
- S0: phone previews (D52). `expo-updates` with a fingerprint runtime version, a `preview` channel, a Restart bar and the running update on the home screen (dev and staging only), `npm run publish:preview` (refuses an update the installed build cannot run) and `docs/PREVIEWS.md`. New preview build installed on the owner's phone; the first update, the sign-in code countdown, reached it without a reinstall. Owner passed all seven S0 phone checks (countdown, 0:00 button, too soon after reopening, a second number), 14 Dec. Android CI now puts its swap file on the second disk. Merged 14 Dec 2026 ([PR #13](https://github.com/MZYXPLX/caffe/pull/13)). **S0 done.**
- Canvas re-exported (version `1797211689-5307`): 1d welcome and 7b check-in success show two rows of three cups (owner: six in a row looked crowded). Merged 14 Dec 2026 ([PR #17](https://github.com/MZYXPLX/caffe/pull/17)).
- Canvas re-exported (version `1797211383-b669`): punch slots are coffee cups (D53), with a new `PunchCups` component, 16px cups in `MiniPunchRow`, and "N more for your reward" under each card; drink names on slots removed. Merged 14 Dec 2026 ([PR #16](https://github.com/MZYXPLX/caffe/pull/16)); CLAUDE.md design rules updated.
- Canvas re-exported (version `1797202669-586c`): sign-in countdown states, "Send a new code in 0:42" (owner approved the prompt and the rename), and "by WhatsApp or SMS" on the phone screen. Merged 14 Dec 2026 ([PR #14](https://github.com/MZYXPLX/caffe/pull/14)); spec sign-in copy matched.

## Next

1. Explore map and motion (D56, D57). The motion design is done (PR #18: the Motion board and tokens in `CLAUDE.md`). The owner settled Explore on 15 Dec as a map that scrolls up (D57); the redraw and rules merged on [PR #19](https://github.com/MZYXPLX/caffe/pull/19) and [PR #20](https://github.com/MZYXPLX/caffe/pull/20) (15 Dec). Next one new preview build with the gesture, animation, haptics, location and camera packages, so the owner reinstalls once; this ends the "no native packages" limit in worker briefs. Then Explore rebuilt as the scroll-up map, with the café sheet at peek and full, and step 5 (list and search). The owner chose check-in and Wallet first (15 Dec).
2. S1 started 14 Dec 2026 (7 steps on one branch, each sent to the owner's phone as an update; steps 1 to 3 in the first Sonnet worker, then one new session per step). Then S2 to S5: every remaining screen with invented data, one batch at a time, each checked by the owner on the phone. S1 starts with the sign-in screens (moved from S4, owner, 14 Dec 2026). S2 starts a new worker session from the M4 branch ([PR #11](https://github.com/MZYXPLX/caffe/pull/11)), not the paused M4 session (one session per major task, owner 14 Dec); delete the M4 session once S2 has taken its branch.
3. Owner, during S2: check the 10-minute idle lock on the phone (not yet tried).
4. D25 (map walk times, M7) and D26 (café pricing, pilot) can wait until after S5.

## Known issues

- **Explore map jitters (S1 step 3).** The owner's phone video, 14 Dec: the map jumps every time it is dragged or pinched. Cause in the code: fingers are handled on the JavaScript thread (`PanResponder`), the moving layer is a JS-driven `Animated` transform, and on lifting the whole scene is rebuilt in JS while Skia redraws a frame later, so the picture jumps; easing (double tap, selecting a hut) rebuilds the scene every frame. Fix: move gestures and the map camera to the UI thread with Gesture Handler and Reanimated driving the Skia drawing, which needs native packages and so a new preview build (add `expo-camera` for S2 to the same build, so the owner reinstalls once). Paused by the owner 14 Dec; now part of the street map and motion work (D56, D57, Next item 1).
- **Press scale differs between boards.** The Motion board says 0.97; the Components board still says buttons scale to 98%. Step 6 built 0.97 on the shared button and Home cards; chips, toggles, the stepper, the PIN pad and the tab bar keep their own press for now. Fix the Components board with the next canvas change.
- **Check-in brightness.** Board 7a says the screen brightens while the code shows; the build has no brightness package, so the line is left out until the new test build.
- **Events on boards C1a to C1c** still show the old map header; the street has its own Events board (3f). Fix with the next canvas change.
- **App motion feels stiff (owner, 14 Dec).** Every movement runs on the JavaScript thread, as no gesture or animation package is installed (workers were told to add no native packages, to keep each step an over-the-air update). The café sheet follows a finger only 24px up and then a separate page slides in, where the map guide has one sheet with peek, half and full. The canvas names only four motions. Fix: D56.
- **Sign-in countdown hard to see.** S0 fixed the "Too many tries" wait with a countdown (owner checked it, 14 Dec). The owner finds "Resend in 0:42" (13px grey, as the canvas draws it) nearly invisible and wants the refused-request countdown red. The canvas now draws them (`1797202669-586c`, [PR #14](https://github.com/MZYXPLX/caffe/pull/14)): "Send a new code in 0:42" on its own line in white 16/24, a 0:00 state, and "asked too soon" states on the phone and code screens with a red line. S1 builds them with the sign-in screens.
- **Counter mode off gives no confirmation.** Turning counter mode off works (server log, 14 Dec), but the phone goes straight to sign-in with no word that it worked, so the owner tried again. Fix in S2 with the canvas counter-off boards.
- **Owner profile mixes customer and owner settings.** By design an owner is also a customer, and the canvas Profile has a "Your café" section. The app's Profile is the plain M2 version; S4 matches it to the canvas.
- **PIN pad while blocked.** After 5 wrong PINs the server blocks that person for 5 minutes (checked on caffe-dev, 13 Dec), but the PIN pad still takes input. Lock the pad and show when they can try again: S2.

- **Card invites do not send yet.** Needs the WhatsApp template `caffe_card_invite` approved (text in `supabase/README.md`) and the `INVITE_LINK_URL` secret on `caffe-dev` (no store page or landing page yet). Until then customers added by phone are still added, with no message.

- **App name tabled (13 Dec 2026).** A brand-name session proposed Commotion ([PR #7](https://github.com/MZYXPLX/caffe/pull/7), notes only, left open). The owner has tabled the name for now; build continues as Caffe. D1 and D42 are unchanged. Decide before the pilot (M6), when the production app id becomes permanent.

- **Grove has 8 slots in the seed.** `supabase/seed.sql` gives Grove Coffee 8 slots; the canvas and the invented data use 6. Match them when M5 connects the screens to the server.
- **"Open now" and board 3a.** The app hides closed cafés while "Open now" is on (except when nothing nearby is open, 3d); board 3a shows a closed café with the chip on. Kept as built unless the owner says otherwise.
- **Mini row cups were 16px.** The canvas draws `MiniPunchRow` cups at 14px (the design prompt asked for 16, and CLAUDE.md said 16 until 14 Dec). Canvas wins: S1 step 4 changes them to 14px.
- **Café page redeem line and D48.** Board 4e says "Punches can only be redeemed at Grove." Rewards, not punches, are redeemed, and with D48 at any café of the brand. Fix the copy on the canvas and in the app ("any Grove café" for chains) in the next canvas update or step 7.
- **Gallery sheet top line.** The ui `Sheet` component still draws the 1px top line D49 removed; only the component gallery uses it. Remove it in a later step.
- **Spec still draws punch dots.** The spec's redrawn screens show the old punch slots; the canvas (`1797211383-b669`, D53 coffee cups) wins. Redraw the spec's cards when S5 updates the canvas and spec.
- **Reward wording varies on the canvas.** Card detail says "standard drink"; Wallet, Home and the reward notice say "free drink" in places. Each café sets its own reward text, so both can be right; the invented data keeps Grove Coffee's "6 punches = 1 standard drink".
- **Example data.** The community board on the canvas lists Margin Notes events at Grove Coffee and Oakline, while its page says it meets at Juniper. Invented data only; no rule is affected.
- **File name.** The people leaderboard board is stored as `Club.dc.html`. The name is internal; "club" must not appear in app copy.

- **Production app id.** Dev and staging use `com.caffeapp.dev` and `com.caffeapp.staging`; prod `com.caffeapp` is a placeholder until D42, which is needed before the first Play upload (M6).
- **Staging uses the dev database.** Only `caffe-dev` exists. Create staging and production Supabase projects before the pilot (M6).
- **Expo template leftovers.** The app icons and splash are still Expo template images; replace before launch. (`app/AGENTS.md` was deleted in M1a.)
- **Debug APK is arm64 only.** It will not install on an x86_64 emulator. Kept that way on purpose to stay within CI disk and time.

- **Sign-in copy names SMS.** The canvas and spec sign-in and invite screens say codes and links come "by SMS". With D20 they can arrive by WhatsApp. The app's sign-in screens already say "WhatsApp or SMS"; keep that when S1 matches them to the canvas, and make the invite copy channel-neutral in S3.

## Risks

Keep this to the few risks that could change the plan. If one does, record the response in `DECISIONS.md` and remove it here.

- **Code and invite delivery.** Sign-in and counter invites go by WhatsApp first with SMS fallback (D20). WhatsApp Business API needs a verified Meta business account and approved message templates, which can take weeks. Status 12 Dec 2026: Meta business portfolio created under the temporary name "Caffe"; verification not started because the business name is not final (verifying then renaming can force re-verification). M2 uses the Meta WhatsApp test number (up to 5 recipients), which needs no verification. Verification must pass before the pilot (M6).
- **Café adoption at the counter.** The loyalty loop only works if baristas scan most orders during busy hours. The pilot (M6) tests this.
- **Organiser follow-through.** Communities are the main draw; launch needs 8 or more running at least one event a month.

## Blocked on the owner

- Step by step for each account below: `docs/ACCOUNTS.md`.
- Google Play Console account ($25, needed by M6), Apple Developer account (later), Meta business verification for WhatsApp (needed by M6; waits on the final business name). WhatsApp app with test number on developers.facebook.com (needed by M2, owner setting it up 12 Dec 2026).
- Collaborators: hadihssn invited with write access on 10 Dec 2026. Add others as needed. Main is not protected (needs GitHub Pro; owner chose the free plan), so "only the owner merges" is by agreement: collaborators must not merge.
- Whether to delete the unused "CafeXP" canvas and the empty "Kaafi Design System" artifact on claude.ai.
