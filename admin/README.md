# Commotion admin

The internal website for the Commotion team (M2c): sign in with a +92 number, then add and edit brands, cafés and café staff, set staff PINs, create communities and set their organisers, answer review reports and create challenges. Next.js (App Router, TypeScript). It runs locally for now; hosting comes later.

## Run it

Needs Node 24 (`.nvmrc`).

```
cd admin
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # http://localhost:3000
```

`.env.local` takes the Supabase project URL and its **publishable (anon) key**: the local stack's from `npx supabase status`, or caffe-dev's from the dashboard (Project Settings, API Keys). Never put a service role or secret key here. The admin refuses to start with one.

To sign in you need an account that is on the Commotion team (a row in `public.admins`). See "Making someone an admin" in `supabase/README.md`. Anyone else sees "This account is not on the Commotion team." The admin never creates accounts: a number must have signed in to the Commotion app once.

## How it is built

- **Every read and write runs as the signed-in admin.** The Supabase client is created per request from the session cookies (`src/lib/supabase/server.ts`), so row-level security applies to everything. There is no service role key anywhere.
- **Sign-in** (`src/app/sign-in/`): phone and 6-digit code with Supabase Auth, using the app's +92 rules. After the code, `is_admin()` decides; a non-admin is signed out straight away.
- **The gate:** `src/proxy.ts` refreshes the session and sends signed-out visitors to `/sign-in`. Every page and server action calls `requireAdmin()` (`src/lib/auth.ts`). RLS checks the same thing again on every query.
- **Forms** post to server actions. The rules live in `src/lib/validation/` as plain functions with unit tests, and match the database checks.
- **Locations** are written as EWKT and read back from the hex EWKB that PostgREST returns (`src/lib/location.ts`).
- **PIN status** comes from `staff_pin_status(cafe_id)` (migration `20261213130000`), which tells admins who has a PIN and when it was set, never the hash.
- **Review reports** (`/reports`) come from `team_review_reports()`: open ones grouped by review, the one due soonest first, then the last 50 answered. Dismiss calls `team_dismiss_reports`, with the reports that were on screen; Remove calls `team_remove_review`, which cannot be undone.
- **People reports** (`/people-reports`) come from `team_people_reports()`: late ones first, then those from somebody who feels unsafe. The team dismisses, removes a photo, removes an answer, suspends or bans the person; each but the first needs a reason, which the person reads, except the one of a ban (`docs/contracts/erase-and-ban.md`). A ban also reaches somebody who deleted their account in the last 30 days. Photos are private files, shown through links the page asks for as the signed-in admin, good for ten minutes. The words that are refused are kept in the SQL editor (`supabase/README.md`).
- **Challenges** (`/challenges`) come from `team_challenges()`, this month and later. The form's hints (a goal the city cannot meet yet, a title or XP already used) never stop a save. A saved challenge can only be turned on or off, and the tables do not record who did it.
- **Communities** (`/communities`) are written straight to the table under row security. Adding an organiser calls `team_add_organiser`, which finds the person by number and makes them a member too; removing calls `team_remove_organiser`, which refuses the last one unless the page has warned. Members are only ever a count, and an organiser's number leaves the server as its last 3 digits. There is no way to hide or delete a community, and no photo upload.
- **Community requests** (`/community-requests`) come from `team_community_requests()`: the ones waiting, oldest first and late ones marked, then the last 50 answered. Approve is the community form with the name fixed and calls `team_approve_community_request`, which creates the community and makes the sender its first organiser. Decline needs a reason, which the sender reads as written, and says whether they can send again. An answer cannot be changed.
- **Hiding a community** calls `team_hide_community`, which also cancels its coming events; `team_show_community` brings it back. `team_allow_community_request` undoes a decline for breaking the rules.
- **Printed cards** (`/cafes/<id>/cards`) make one-time cards with `team_make_cards()` and print them on A4, eight to a page. The codes are in that one answer only, so the sheet cannot be opened again: withdraw a lost batch and make a new one. `/cafes/<id>/cards/table-code` prints the plain code for tables and the counter, four to a page. The sheets are `src/components/PrintSheet.tsx` and `print.css`.
- **Flags** (`/flags`) come from `team_flags()`: the open ones, newest first, then the last 50 answered. An answer is Dismiss or Mark as dealt with, with an optional note, and calls `team_answer_flag`.
- **Verification** (`/verification`) is for reviewers, a role apart from the team that is given in the SQL editor (`supabase/README.md`, "Verifying people"). A reviewer who is not an admin can sign in and sees only this page. An admin who is not a reviewer sees the counts by day and the files that are not deleted yet, but no person. Opening a request writes down who looked at the video, and only then storage gives a link, good for two minutes. The decision deletes the video at once, as the signed-in reviewer: there is no secret key in the admin for it.
- **Shared with the app:** the database types (`@db/types` points at `app/src/lib/database.types.ts`), and copies of `app/src/lib/phone.ts` and `authErrors.ts`, which a test keeps identical.

## Checks

```
npm run lint
npm run typecheck
npm test
npm run build
```

CI runs the same in `.github/workflows/admin-ci.yml`.

## Hours

Each day takes `08:00-23:00`, several ranges separated by commas, or blank for closed. A closing time at or before the opening time runs past midnight (`18:00-02:00`, or `08:00-00:00` for midnight). Stored as `{"mon": [["08:00", "23:00"]], ...}`: `{}` means hours not given yet; once any day has hours, closed days are stored as `[]`.
