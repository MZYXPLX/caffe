# Status

Last updated: 17 Dec 2026

Keep this page short and true. Only the PM session edits it; workers log their work in `SESSIONS.md`. The page as it stood before the redesign, with every older task and its pull request, is `archive/status-2026-12-17.md`.

## Where we are

- **Phase:** Phase 1, screens first (D51). The app is called Commotion since 16 Dec 2026 (D1, [PR #23](https://github.com/MZYXPLX/caffe/pull/23)); repo, app ids and internal keys keep the old name.
- **The design changed.** On 17 Dec 2026 the owner approved a redesign of the whole app (D64 to D70). `CLAUDE.md`, the spec and `design/` describe it. Find any screen by number in `design/BOARDS.md`.
- **Done:** M0 to M3 (setup, components, accounts, loyalty server) and S0 (phone previews).
- **Built in the old look, not done:** customer screens (S1), counter and staff screens (S2, M4) and the simulated world (D63). They work end to end on invented data; the new design build (N1 to N11 in `MILESTONES.md`) brings them to the new boards.
- **Then:** S5, the owner walks every flow and gives one change list; after that M5 onward connects the screens to real services.

## Current task: the new design build

Several workers at once after N1 (D69). Order of work and board numbers: `MILESTONES.md`.

| Step | Branch | State |
|---|---|---|
| N0 records | `design-lit-block` ([PR #24](https://github.com/MZYXPLX/caffe/pull/24)) | merged 17 Dec 2026 |
| N1 shared parts, tools | `n1-shared-parts` ([PR #27](https://github.com/MZYXPLX/caffe/pull/27)), `n1-tools` ([PR #34](https://github.com/MZYXPLX/caffe/pull/34)) | merged 17 Dec 2026. Running: `n1-native`, the native packages for the test build (photo picker, notifications, network state), session `local_c5943036-f92a-4eab-b414-e331fafbf9da` |
| N2 Explore map | `n2-map` ([PR #32](https://github.com/MZYXPLX/caffe/pull/32)) | merged 17 Dec 2026. Running: `n2-fixes` ([PR #36](https://github.com/MZYXPLX/caffe/pull/36)), session `local_a499bc63-0b44-4c06-827e-4f919fcdc04c` |
| N3 Café | `n3-cafe` ([PR #33](https://github.com/MZYXPLX/caffe/pull/33)) | merged 17 Dec 2026. Running: `n3-fixes` ([PR #38](https://github.com/MZYXPLX/caffe/pull/38)), session `local_8f9e79e3-5c7c-4f5e-80da-3c4dd044b7f8` |
| N4 Check in and wallet | `n4-wallet` ([PR #31](https://github.com/MZYXPLX/caffe/pull/31)), `n4-fixes` ([PR #37](https://github.com/MZYXPLX/caffe/pull/37)) | merged 17 Dec 2026, with every design fix. Left: 9.4, which needs N7's events part. Its session `local_9514a4d1-f793-42cc-8b6f-76f351f8fabe` has finished |
| N7, N6a, N5 | `n7-world` then `n7-communities`, `n6a-home`, `n5-counter` | next, in this order. Not started: the app starts no more than five linked sessions by itself, so cards wait for the owner's word |
| N8, N9a, N9b, N6b, N10 | named after the step | after those, in this order |
| N11 join it up | `n11-join` | last |

States: next, prompted, in review, accepted, merged, rejected.

**All work pauses at 7 pm on 17 Dec 2026** (owner). After that nothing starts or merges until the owner says to carry on.

**Design fixes still open** (from the design session's check of N2 to N4)
- N2, in `n2-fixes`: a band of streets missing on first open or while scrolling fast; the mark over the "Juniper · Mon" label on 5.7; labels of cafés out of focus too dim; then pictures at 200% text. The first three belong in the test build.
- N3, in `n3-fixes`: new pictures of 8.1 to 8.5 and 8.7 on the new map, with Oakline large on the small map; star bars as a share of all reviews; Route on one line at 360; then grey ring when closed, larger café on 8.6, outlined tag chips, 8.13 headline at 30/36. The first three belong in the test build.

## Next

1. N1, then N2 to N10 side by side in the order in `BUILD-BRIEFS.md`, each merged after the PM has checked it. The design session (`local_53782ce8-b7c2-4879-a69f-2f4efb9e1e87`) compares each merged group with the sheet and sends one list of fixes; small differences go on that list instead of holding up a merge.
2. N11: every journey on board 1.2 works with no dead ends.
3. New test build for the owner's phone. The app's name and permission texts are native, so the installed build (`771a61e3`) gets no more updates. The owner said yes on 17 Dec 2026 to one build (free limits only). Make it once the main journeys work on `main` and `n1-native` is merged.
4. On `caffe-dev` after the rename: `npx supabase db push`, then redeploy `send-sms` and `staff-add-customer`.
5. D25 (map walk times, M7) and D26 (café pricing, pilot) can wait until after S5.

## Known issues

**New design**
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **Café building and colour** are in the app's data layer only. The `cafes` table and the admin need the two fields before M7.
- **The sheet still says Caffe** in its copy. The app says Commotion.

**Carried over, still true**
- **A scanned code lasts 30 to 60 seconds** (one window either side). A barista who takes longer sees "That code is out of date" and scans again. Watch in S5 and the pilot (M6).
- **Simulated barista edge cases, untested:** if the phone is locked while the barista waits for the next code, the scan may still go through on the expired pass; with "The phone's own" location the map can jump to the front when two cafés swap places (look again in M7).
- **Redeem code has no server support.** The read-out digits are invented, and the redeem QR is the check-in pass code. Needs a decision before M5.
- **Reward lines and D48.** Rewards are used at any café of the brand. Where a board says punches can only be redeemed at one café, use the brand wording.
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
