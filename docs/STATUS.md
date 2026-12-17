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
| N1 shared parts and café icons | `n1-shared-parts` | prompted 17 Dec 2026 on Opus, session `local_c5943036-f92a-4eab-b414-e331fafbf9da`; the owner said to start N2 to N10 once it is merged |
| N2 to N10 page groups | one branch each | after N1; briefs, file owners and order in `BUILD-BRIEFS.md` |
| N11 held boards | | waits for the owner's review |

States: next, prompted, in review, accepted, merged, rejected.

## Next

1. N1, then N2 to N10 side by side, each merged after the PM has checked it against its boards.
2. New test build for the owner's phone. The app's name and permission texts are native, so the installed build (`771a61e3`) gets no more updates. Ask the owner before building.
3. On `caffe-dev` after the rename: `npx supabase db push`, then redeploy `send-sms` and `staff-add-customer`.
4. The owner reviews the held boards and answers the 21 design questions (`DECISIONS.md`, "Open questions from the design sheet").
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

- Review of the held boards and the 21 design questions.
- Trademark check of "Commotion" by a lawyer before launch, and the domains in `docs/BRAND-NAME.md`.
- Accounts, step by step in `docs/ACCOUNTS.md`: Google Play Console (needed by M6), Apple Developer (later), Meta business verification for WhatsApp (needed by M6).
- Main is not protected on the free plan, so "only the PM merges" is by agreement.
