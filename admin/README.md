# Commotion admin

The internal website for the Commotion team (M2c): sign in with Google, then add and edit brands, cafés and café staff, set staff PINs, create communities, make one-time links for owners, organisers and the team, answer review reports and create challenges. Next.js (App Router, TypeScript). It runs on your own computer for now; how to put it online is in `docs/ADMIN-HOSTING.md`.

## Run it

Needs Node 24 (`.nvmrc`).

```
cd admin
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev                  # http://localhost:3000
```

`.env.local` takes the Supabase project URL and its **publishable (anon) key**: the local stack's from `npx supabase status`, or caffe-dev's from the dashboard (Project Settings, API Keys). Never put a service role or secret key here. The admin refuses to start with one.

Only an account on the Commotion team (a row in `public.admins`) gets in. Anyone else reads "This account is not on the Commotion team. You are signed out.", and an empty account that their sign-in made is taken away again. Signing in never gives the role: a one-time code does, or SQL.

## Addresses for Google sign-in

Google never sees the admin's own address: it goes back to Supabase, and Supabase goes back to the admin. `<ref>` is the project in `SUPABASE_URL`. Do this for each project an admin signs in to.

| Where                                                                                | Add                                           | For                                                                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------- |
| Google Cloud, Clients, the **Web application** client, Authorised redirect addresses | `https://<ref>.supabase.co/auth/v1/callback`  | a hosted project, wherever the admin runs. The app's sign-in uses the same one. |
| The same                                                                             | `http://127.0.0.1:54321/auth/v1/callback`     | the local Supabase stack only                                                   |
| Supabase, Authentication, URL Configuration, Redirect URLs                           | `http://localhost:3000/auth/callback`         | the admin on your own machine                                                   |
| The same                                                                             | `https://<the admin's address>/auth/callback` | a hosted admin (`docs/ADMIN-HOSTING.md`)                                        |

- The address must match to the letter. `localhost` and `127.0.0.1` are two addresses, and another port is another address.
- For the local stack the list is `additional_redirect_urls` in `supabase/config.toml`. It has `http://127.0.0.1:3000/**` and `http://localhost:3000/**`.
- When Google is done and you land on `thecommotion.app` instead of the admin, the address is missing from the Supabase list.
- Once the admin for production is hosted, take `localhost` off production's list.

## The first member of the team

A new database has nobody on the team, so nobody can make a link in the admin. Once per database:

1. In Supabase, SQL Editor: `select private.new_role_link('team', 'Their name');`. The answer holds a `code`.
2. On the admin's sign-in page, open "I have a one-time code to join the team", type the code, and sign in with Google.
3. The next page shows whom the code is for and which account you used. Press "Join the team".

The code works once, for 7 days. Everyone after that gets a link from Team in the admin, and uses its code in the same way. A reviewer of verifications gets that role in the SQL Editor (`supabase/README.md`), after signing in to the Commotion app once. Taking somebody off the team, or off the verifications, is a button on Team, which keeps who did it. The last member stays.

## How it is built

- **Every read and write runs as the signed-in admin.** The Supabase client is created per request from the session cookies (`src/lib/supabase/server.ts`), so row-level security applies to everything. There is no service role key anywhere.
- **Sign-in** (`src/app/sign-in/`): Google through Supabase Auth, which comes back to `/auth/callback`. `is_admin()` decides. Somebody who only checks verifications (`is_verification_reviewer()`, a role apart from the team) goes to `/verification` and can open nothing else. Anybody else goes to `/not-on-team`, which signs them out and says why. A code typed first waits in a cookie for ten minutes, and `/sign-in/join` uses it when its button is pressed. The phone code form is still there and shows only while `sign_in_options().phone` is true, the switch the app follows too; it is off in production.
- **One-time links** (`src/app/(team)/role-links/`, `src/components/RoleLink*.tsx`): `team_make_role_link` for an owner or a staff member on a café's pages, for an organiser or co-host on a community's page, and for the team on `/team`. The code is in that one answer and can never be read again. The lists come from `team_role_links`. Nobody is found by phone number any more; the pages show names.
- **Banned and deleted accounts:** staff and organisers whose account is banned are marked, from `team_bans()`. Somebody who deleted their account, or who has no account and left a year ago, shows as "Former staff" with "Name erased" among the removed staff.
- **The gate:** `src/proxy.ts` refreshes the session and sends signed-out visitors to `/sign-in`. Every page and server action calls `requireAdmin()` (`src/lib/auth.ts`). RLS checks the same thing again on every query.
- **Forms** post to server actions. The rules live in `src/lib/validation/` as plain functions with unit tests, and match the database checks.
- **Cafés** (`/cafes`) come from `team_cafes()`, 50 a page, with a search by name and a filter for the punch card. A café is added with or without one; choosing a brand gives it its card at once. Ticking cafés in the list, or the button on a café's page, opens `/cafes/give-card`, which says how many people will be told and then calls `team_give_card`. `/cafes/hours` holds the general opening hours. Staff and counter phones show only for a café with a card.
- **Events** (`/events`) come from `team_events()`: coming ones soonest first, then what was, 50 a page, with a search and a switch for cafés without a punch card. `/events/[id]` calls `team_event()` and cancels with `team_cancel_event()`: one event or all that are left of its run, with a reason the hosts read (`docs/contracts/events-access.md`, "For the team").
- **Card requests** (`/card-requests`) come from `team_card_asks()`: how many people asked at each café, in all and by month, the most asked first. Never who.
- **Locations** are written as EWKT and read back from the hex EWKB that PostgREST returns (`src/lib/location.ts`).
- **PIN status** comes from `staff_pin_status(cafe_id)` (migration `20261213130000`), which tells admins who has a PIN and when it was set, never the hash.
- **Review reports** (`/reports`) come from `team_review_reports()`: open ones grouped by review, the one due soonest first, then the last 50 answered. Dismiss calls `team_dismiss_reports`, with the reports that were on screen; Remove calls `team_remove_review`, which cannot be undone.
- **People reports** (`/people-reports`) come from `team_people_reports()`: late ones first, then those from somebody who feels unsafe. The team dismisses, removes a photo, removes an answer, ends a hangout (`docs/contracts/hangouts.md`: the report shows what was planned, and not where), suspends or bans the person; each but the first needs a reason, which the person reads, except the one of a ban (`docs/contracts/erase-and-ban.md`). A ban also reaches somebody who deleted their account in the last 30 days. Photos are private files, shown through links the page asks for as the signed-in admin, good for ten minutes. The words that are refused are kept in the SQL editor (`supabase/README.md`). A reported chat message opens with a button: it shows the copy the report made, the message with up to 5 before and after it, and each opening is logged. Nothing here opens a chat (`docs/contracts/chat.md`).
- **Challenges** (`/challenges`, not in the menu while `CHALLENGES_SHOWN` in `src/components/Nav.tsx` is false) come from `team_challenges()`, this month and later. The form's hints (a goal the city cannot meet yet, a title or XP already used) never stop a save. A saved challenge can only be turned on or off, and the tables do not record who did it.
- **Communities** (`/communities`) are written straight to the table under row security. An organiser joins with a one-time link, which makes them a member too; removing calls `team_remove_organiser`, which refuses the last one unless the page has warned. Members are only ever a count. A community is never deleted, only hidden. Its photos come from the app; the team can take one off, with a reason.
- **Community requests** (`/community-requests`) come from `team_community_requests()`: the ones waiting, oldest first and late ones marked, then the last 50 answered. Approve is the community form with the name fixed and calls `team_approve_community_request`, which creates the community and makes the sender its first organiser. Decline needs a reason, which the sender reads as written, and says whether they can send again. An answer cannot be changed.
- **Hiding a community** calls `team_hide_community`, which also cancels its coming events; `team_show_community` brings it back. `team_allow_community_request` undoes a decline for breaking the rules.
- **Missing cafés** (`/missing-cafes`) come from `team_missing_cafes()`: the names people could not find in the app, the most asked for first and never who asked, then the last 50 answered. Added, which can point to a café that is here under such a name, and Not a café call `team_answer_missing_cafe` and take the name off the list. Put back on the list undoes it.
- **Deleted accounts** (`/deleted-accounts`) come from `team_deleted_accounts()`: who deleted their account in the last 30 days, with a search by name. Put back calls `team_put_back_account` and says how many things could not come back (`docs/contracts/erase-and-ban.md`). Nobody is told.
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

## The tour in a real browser

`tour/tour.mjs` does the team's work in the admin with Playwright and Chrome, against a local Supabase stack with the seed and invented people: it approves and declines, cancels, answers reports, bans, makes and uses one-time links, and after each step looks in the database whether it happened. `world.mjs` holds the people and what they send, `people.mjs` and `places.mjs` the work, `doors.mjs` the ways in and out. Google cannot be used there, so the tour answers in its place, and everything after Google is the real thing. It also fails on a word that left Commotion, on an error in the browser and on a page that is wider than the window. It runs on GitHub, not on the laptop: the workflow "Admin tour" starts on a pull request that changes `admin/`, or by hand (`gh workflow run admin-tour.yml --ref <branch>`). The pictures of every page, wide and at 390px, are in the run's artifact `admin-tour` (`gh run download <run id> -n admin-tour`). The tour has its own `package.json`, so the admin's packages stay as they are.
