# Session log

One entry per working session, newest first. Keep each entry to a few lines: what changed, what was decided, what is next. Use the same shape every time.

```
## 9 Dec 2026 · Claude Code · <who ran it>
Changed: ...
Decided: ... (IDs from DECISIONS.md)
Next: ...
```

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
