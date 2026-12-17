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
| N1 shared parts, tools, native packages | `n1-shared-parts`, `n1-tools`, `n1-native` (PRs [#27](https://github.com/MZYXPLX/caffe/pull/27), [#34](https://github.com/MZYXPLX/caffe/pull/34), [#40](https://github.com/MZYXPLX/caffe/pull/40)) | merged 17 Dec 2026 |
| N2 Explore map | `n2-map`, `n2-fixes`, `n2-closed` (PRs [#32](https://github.com/MZYXPLX/caffe/pull/32), [#36](https://github.com/MZYXPLX/caffe/pull/36), [#42](https://github.com/MZYXPLX/caffe/pull/42)) | merged 17 Dec 2026, with every design fix. Speed still to be seen on a phone |
| N3 Café | `n3-cafe` ([PR #33](https://github.com/MZYXPLX/caffe/pull/33)), `n3-fixes` ([PR #38](https://github.com/MZYXPLX/caffe/pull/38)) | merged 17 Dec 2026, with every design fix |
| N4 Check in and wallet | `n4-wallet` ([PR #31](https://github.com/MZYXPLX/caffe/pull/31)), `n4-fixes` ([PR #37](https://github.com/MZYXPLX/caffe/pull/37)) | merged 17 Dec 2026, with every design fix. Left: 9.4, which needs N7's events part. Its session `local_9514a4d1-f793-42cc-8b6f-76f351f8fabe` has finished |
| N7 Communities and events | `n7-world`, `n7-communities`, then `n7-fixes` | data merged 17 Dec 2026 (PRs [#50](https://github.com/MZYXPLX/caffe/pull/50), [#56](https://github.com/MZYXPLX/caffe/pull/56)). 12.1 to 12.14 merged the same day ([PR #55](https://github.com/MZYXPLX/caffe/pull/55)). Its fixes merged the same evening ([PR #60](https://github.com/MZYXPLX/caffe/pull/60)); the design check of them is next (worker `local_c0453b9b-5650-4c1e-a961-1425538ddd18`) |
| N6a Sign in and Home | `n6a-home`, then `n6a-fixes` | 6.1 to 6.10, 7.1 and 7.2 merged 17 Dec 2026 ([PR #49](https://github.com/MZYXPLX/caffe/pull/49)). Its nine fixes merged the same day ([PR #64](https://github.com/MZYXPLX/caffe/pull/64)) and passed the design check. Its session `local_d2bdcf65-5600-4888-8f27-69c77bb79932` has finished |
| N5 Counter and staff scan | `n5-counter`, then `n5-fixes` | 15.1 to 16.14 and 17.1 to 17.4 merged 17 Dec 2026 (PRs [#52](https://github.com/MZYXPLX/caffe/pull/52), [#58](https://github.com/MZYXPLX/caffe/pull/58)). Its design fixes merged the same day ([PR #65](https://github.com/MZYXPLX/caffe/pull/65)) and passed the design check. Its session `local_2de69aa5-463f-4d04-b6e6-76a36e1df60a` has finished |
| N8 Leaderboard and challenges | `n8-season` | [PR #53](https://github.com/MZYXPLX/caffe/pull/53) accepted 17 Dec 2026 after one round back; it merges once `main` is merged in. Then `n8-map`: the map's challenge cafés follow the real challenges, merged only after the design session has seen its pictures (worker `local_065021e6-9f0c-4c63-b52c-1acc55c7f2c9`) |
| 9.4 Check in at an event | `n4-event` | accepted 17 Dec 2026 and passed the design check; [PR #63](https://github.com/MZYXPLX/caffe/pull/63) merges when its builds pass (worker `local_c624cbf4-4e6c-4e65-a444-1a8e1b94b947`) |
| N9b Café owner | `n9b-owner`, then `n9b-fixes` | 14.1 to 14.9 merged 17 Dec 2026 ([PR #62](https://github.com/MZYXPLX/caffe/pull/62)). `n9b-fixes` under way: six points, with the manager's design list to come (worker `local_00f2e577-37c9-4d00-b201-28771f317669`) |
| N9a Organiser | `n9a-organiser` | [PR #66](https://github.com/MZYXPLX/caffe/pull/66) reviewed 17 Dec 2026: large-text fixes and four small design fixes before the merge (worker `local_4d1154de-9f74-4d17-a9da-03e4967d1519`) |
| N6b Profile and notifications | `n6b-profile` | started 17 Dec 2026 on the owner's go-ahead (worker `local_251074ba-e0dc-42d3-9bc2-ae24ebeea985`) |
| N10, N11 | named after the step | after those, in this order |
| N11 join it up | `n11-join` | last |

States: next, prompted, in review, accepted, merged, rejected.

**Running again.** The owner said to carry on at about 7:30 pm on 17 Dec 2026, so the 7 pm pause is over. PM 3 runs the build from here. Two old branches look unmerged but need nothing: `n1-shared-parts` (its last commits came in through PR #34) and `design-cup-punch-slots` (a tweak to the retired canvas).

**In `main` in the new design:** shared parts, Explore map, café screens, check in and wallet (N1 to N4), and, with design fixes still to come, counter and staff (N5), sign in and Home (N6a), communities and events (N7), owner (N9b). **Not yet in `main`:** check in at an event (9.4), leaderboard and challenges, organiser, profile, offline and error states, and joining it all up (N8, N9a, N6b, N10, N11).

## Next

1. N6b is ready now and waits for the owner to type the go-ahead in the PM's chat; then N10, then N11. The PM starts them itself (the app runs a limited number at once), with the briefs under "Next workers" in `BUILD-BRIEFS.md`, each merged after the PM has checked it. If the app refuses to start one, tell the owner which worker has to finish first. The design session (`local_53782ce8-b7c2-4879-a69f-2f4efb9e1e87`) compares each merged group with the sheet and sends one list of fixes; small differences go on that list instead of holding up a merge. Publish a preview update after each merged group (`docs/PREVIEWS.md`).
2. N11: every journey on board 1.2 works with no dead ends.
3. **New test build: ready 17 Dec 2026, 4:39 pm, from `b775f29`** ([build page](https://expo.dev/accounts/mzyxplx/projects/caffe/builds/449496d1-adbd-4798-9c9e-f642ca9b806c)). It is the one build the owner allowed (free: 7 of 30 used this month before it), and replaces `771a61e3`. Not yet opened on a phone. The update check passes against it. The build itself holds N1 to N4. Last update: 17 Dec 2026, about 11:15 pm, the code of `b6899b7` (adds the counter's event screens, the owner's pages, 9.4 and the fixes for Home, counter and communities; update group `115442ea-e95a-47fd-8c85-e3cc2c92e094`), not yet seen on a phone. With it, profile is still in the old look and Leaderboard says "not built yet". Later groups reach it as preview updates, so **until the owner allows another build, add no native package and do not change `app.config.ts`, the `scripts` in `app/package.json` or `app/.gitignore`** (`docs/PREVIEWS.md`).
4. On `caffe-dev` after the rename: `npx supabase db push`, then redeploy `send-sms` and `staff-add-customer`.
5. D25 (map walk times, M7) and D26 (café pricing, pilot) can wait until after S5.

## Known issues

**New design**
- **Tests time out on the owner's computer** when several workers run at once (the gallery and other heavy screens pass 5 seconds). Trust CI, or run the failing file again with `--testTimeout=60000`.
- **Not checked in the design:** screens other than the map at 360px and at the largest text, and how fast the new map runs on a real phone. Workers check the first two as they build; the last needs the owner's phone.
- **Blank street at 360px:** on 14.1 and 8.6 the street behind the café drew blank in the web preview. N9b is finding out whether it is the app or the picture tool.
- **Café building and colour** are in the app's data layer only. The `cafes` table and the admin need the two fields before M7.
- **Map challenge colour changes** (manager, 17 Dec 2026): "Late shift" goes, and cyan follows the person's unfinished challenges, the same list as 11.4. N8 does it on `n8-map` after PR #53. Merge it only after the manager has seen the new map pictures.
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
