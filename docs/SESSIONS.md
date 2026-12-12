# Session log

One entry per working session, newest first. Keep each entry to a few lines: what changed, what was decided, what is next. Use the same shape every time.

```
## 9 Dec 2026 · Claude Code · <who ran it>
Changed: ...
Decided: ... (IDs from DECISIONS.md)
Next: ...
```

## 12 to 13 Dec 2026 · Claude Code · worker (brand name)
Changed: Ran the brand name search with the owner: about 80 names screened for meaning, domains, app stores and trademarks. Added `docs/BRAND-NAME.md` with the pick, every check, the open items and the rejected names with reasons.
Decided: The owner chose **Commotion** to replace the working name Caffe (D1). For the PM: record it in `DECISIONS.md` and link it to D42 (production app id from the owned domain, for example `com.getcommotion`). Also for the PM, from the same talk: the owner plans a stage 3 after communities, personal **beacons** ("anyone up for chess at Grove, 7 pm", people nearby respond, the host accepts), and a move abroad to cities where meeting people is expensive. Neither is in the plan or the decisions yet. Café pricing (D26) is still a default; the owner discussed café subscriptions, labelled brand sponsorship of challenges and later ticket fees, with users never paying to meet people.
Next: Owner gets a trademark lawyer to clear Commotion (Pakistan, UK, US), registers getcommotion.com and getcommotion.app, and checks social handles. Renaming the app and docs from Caffe is a separate task. Stopped on branch `claude/brand-name-shortlist-c75cf2` with PR #7 open; merged main to clear a conflict in this file.

## 12 Dec 2026 · Claude Code · worker (M1b)
Changed: Built the rest of M1 in `app/src/components/`: `Sheet` (peek 40%, swipe or tap the handle for full, body scrolls when open), `TabBar` and `StaffBand`, `MiniPunchRow` (6 to 12 slots), `CommunityMark` (Lora initials in a 2px ring, today and 50% later this week), `QrCode` with the pink `CodeTimer` (`qrcode` package, drawn with react-native-svg), `Stepper` (56 buttons, 22/28 tabular, max 20 by default per D23), and the Skia `Hut` in `map/` (pink, lime, cyan, plus closed, selected, reward ready and cluster looks, with the halo). Added `@shopify/react-native-skia` 2.14.0 and `qrcode`. New tokens: `qrLight`, `qrDark`, `sheetShadow`, `circle()`, opacity steps, sheet, punch dot, mark, tab bar and timer sizes. The gallery now shows every colour token, type, spacing, radius, borders and every M1 component, with a web-only "Text 200%" preview. Fixed the M1a headline issue: headlines and café names stop growing at 150%, so long words wrap at word boundaries on 360 wide. Tab labels stay at 12. Tests for every component (94 in all). Screenshots in `docs/screenshots/m1b/`.
Decided: Nothing new. For the PM (Deviations in the PR): the stepper number follows CLAUDE.md and the prompt (22/28 Atkinson), but the canvas draws Lora 34/40, so a rule and the canvas disagree and the owner should pick one; tab labels do not grow with the system font; community initials stay fixed inside the ring; the sheet uses 2 snaps (peek, full) as CLAUDE.md says, while MapKit shows a third, half; QR quiet zone is the canvas 16px.
Next: Owner reviews the PR on branch `m1b-components-gallery`, checks the gallery on a phone at the largest font (steps in the PR), and decides the stepper number size. Stopped after the commit adding this entry; nothing left to build for M1b. If accepted, the M1 exit check has passed.
CI fix-up: Skia's native build ran the runner out of memory. The Android job now adds 10 GB of swap and caps Gradle (2 workers, 4 GB heap, no parallel) and CMake (2 jobs); arm64-v8a only as before. Runs 48925192376 and 48925188414 passed.

## 12 Dec 2026 · Claude Code · worker (M1a fixup)
Changed: Rechecked the merged M1a code against the new design rules on main (D43). Added the extra type sizes to the type scale: `topBar` 18/24 at 600, `stepper` 22/28, `code` 24/32 at 600, with a per-variant default weight in `Text`. `Card bordered` now also takes a colour token, so a card can show state with its accent border (reward-ready, your own leaderboard row). Gallery shows both; 63 tests.
Decided: Nothing new. Everything else already matched: colours and their meanings, card borders by kind, small radii, 16px gutter at 360 or narrower, focus ring, buttons. The tab bar (active tab rule) comes in M1b.
Next: Owner reviews the PR on branch `m1a-fixup`. Stopped after the commit adding this entry.

## 12 Dec 2026 · Claude Code · worker (M1a)
Changed: Full token set in `app/src/theme/` (every CLAUDE.md colour plus the canvas extras `mapTile` #141E26, `cautionBg` #3A2E1F, `scrim`, `pressedOverlay`, `onAction`, `onNeon`, `shadow`; 4px spacing, gutter, radii, tap targets, button heights, icon sizes, focus ring, type scale). Lora 500 and Atkinson Hyperlegible Next 400/600/700 from `@expo-google-fonts`, loaded before the splash hides. `lucide-react-native` icons through one `Icon` component. `Text`/`Heading`/`Body`/`Label`, `Button` (primary, secondary, quiet, destructive; default, pressed, focus, disabled; compact 48, regular 56, staff 64), `FilterChip`, `StatusChip`, `Card`, `InnerBox`, `TextField` and `PhoneField` in `app/src/components/ui/`. Dev and staging gallery at `/gallery`, linked from the home screen. Tests for every component, a test that fails on colour literals outside `src/theme` or radii above 24, and a copy-rules test on the gallery. Screenshots at 360 wide and at 200% zoom in `docs/screenshots/m1a/`. Deleted `app/AGENTS.md`; README updated.
Decided: Nothing new. For the PM (details under Deviations in the PR): buttons use the canvas heights 56 regular, 48 compact, 64 staff, above the CLAUDE.md minimums; cards follow CLAUDE.md (no border) where the canvas tokens board shows a 1px line; text fields wrap long values instead of scrolling sideways so the largest font does not clip; the gallery headline breaks long words at 200% zoom on a 360 screen, which the design may want to address. The owner then updated the canvas twice (latest version 1797029525-7739), re-exported here into `design/canvas/`: primary buttons now have a 1px border in their own colour on every screen, and the focus ring sits on the edge with no gap, over the border on bordered buttons. The components match it. The canvas draws the destructive button's focus ring in danger while its note says text colour; the code follows the drawing, and the owner confirmed red is right (12 Dec 2026). The second update changed only text: pink now also covers the check-in timer and route, action also covers the staff mode band, check-in, leaderboard, list and staff cards get a 1px line (`Card bordered`), and small radii were added. For the PM: CLAUDE.md and the spec still give the old colour meanings and the old card border rule, so they need updating to match the canvas.
Next: Owner reviews the M1a pull request on branch `m1a-tokens-basics`. Still owed: an on-phone check at the largest system font (the 200% browser zoom is only a stand-in). Stopped after the commit adding this entry. Next task is M1b.

## 10 to 12 Dec 2026 · Claude Code · worker (M0b)
Changed: Per-environment app ids in `app/app.config.ts` (`com.caffeapp.dev`, `com.caffeapp.staging`; prod `com.caffeapp` marked as a placeholder until D42). Linked the app to the EAS project `@mzyxplx/caffe` and added `app/eas.json` (development, preview, production). Created the Supabase project `caffe-dev` in ap-south-1 (Mumbai), added `supabase/` at the repo root, linked it, and pushed one migration enabling PostGIS (3.3). Added `@supabase/supabase-js` and `expo-dev-client`, `app/src/lib/supabase.ts`, the `textMuted` token, and a dev and staging line under "Caffe" showing the environment and whether the server answered. Supabase URL and publishable key are in EAS environment variables (development and preview) and the git-ignored `app/.env.local`. EAS preview and development Android builds both succeeded. The owner installed the preview build on an Android phone and reported "Server reachable". README updated.
Decided: Nothing new. For the PM: the preview build was used for the phone check, because the development client needs a computer running Metro; the anon key slot holds Supabase's publishable key (the newer replacement for the legacy anon key); the caffe-dev database password was generated at random and not stored, so the owner resets it in the dashboard if direct database access is ever needed.
Next: Owner reviews PR #2 on branch `m0b-eas-supabase`; nothing left to build for M0b. Stopped after the commit adding this entry. If accepted, M0 exit check has passed and the PM can tick M0.

## 9 to 10 Dec 2026 · Claude Code · worker (M0a)
Changed: Added the Expo app scaffold in `app/` (SDK 58, TypeScript strict, Expo Router, placeholder screen using the `bg` and `text` tokens from `app/src/theme/colors.ts`), dev, staging and prod via `APP_ENV` in `app.config.ts`, `.env.example` with empty placeholder keys, ESLint with Prettier, `tsc`, Jest with jest-expo and one smoke test, Node 24 pinned, and `.github/workflows/app-ci.yml` that runs the checks, then `expo prebuild` and `assembleDebug`, and uploads the debug APK. The first CI run ran out of runner disk building four ABIs; CI now frees disk and builds arm64-v8a only (run 48378899131 green, APK attached).
Decided: Nothing new. Open item for the PM: the app id is the placeholder `com.caffe.dev` for all three environments until store accounts exist (M0b).
Next: Owner reviews the M0a pull request. Stopped on branch `m0a-app-scaffold` after the CI fix commit plus this log entry; nothing left to build for M0a. PM to decide whether an x86_64 APK is wanted for emulators. Next task is M0b.

## 9 Dec 2026 · Claude Code · project owner
Changed: Made the repo self-contained for other sessions and people. Moved `CLAUDE.md` to the root, added `README.md`, `docs/` (status, milestones, decisions, this log), a snapshot of the design canvas in `design/canvas/`, and moved superseded files to `archive/`.
Decided: Nothing new.
Next: Owner confirms defaults in `DECISIONS.md`; start M0.

## 8 to 9 Dec 2026 · Claude Code · project owner
Changed: Added communities and events to Phase 1 across the build spec and `CLAUDE.md`. Wrote a Claude Design prompt for the community screens (`design/prompts/communities-screens.md`); the owner built them on the canvas; the spec was rebuilt to match, with the full communities flow. Plan grew to 16 milestones, about 25 weeks. Repo created and pushed to GitHub.
Decided: D8.
Next: Confirm community defaults D27 to D36.

## Oct to Dec 2026 · Claude Code · project owner
Changed: Product scope, design directions, the neon isometric aesthetic, the design canvas, a promo video (on the owner's machine), and the first build spec and `CLAUDE.md`. Details in `archive/handoff-2026-10.md`, which is out of date on design choices.
Decided: D1 to D7.
