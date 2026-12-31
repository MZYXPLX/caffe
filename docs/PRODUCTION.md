# The production server, from nothing

Follow from top to bottom. **Owner** means the project owner, **PM** the project manager session. `<ref>` is the production project's id, in its address `https://<ref>.supabase.co`. No secret goes into this repository, a chat or a screenshot. `caffe-dev`, the test project, is not changed by any step here.

**Waits for something:** [domain] `thecommotion.app` bought and serving pages; [Apple] developer account approved; [Play] Google Play account verified. Steps without a mark can be done today.

## 0. The owner decides first

| Question | Choice and cost a month |
|---|---|
| Plan | Supabase Pro, US$25, with US$10 of compute credit that covers one Micro project. Free projects pause after a week without use and have no daily backups. |
| Store review project (step 9) | A second project. In the same Pro organisation US$10 more; in a separate free organisation US$0, but it pauses when idle, also during a review. |
| `caffe-dev` | Leave it in a free organisation (US$0). In the Pro organisation it costs US$10 more. |
| Admin website (step 11) | A host for a Next.js server app. Vercel Pro is US$20 a seat (its free plan is for non-commercial use); other hosts not priced. |
| Point-in-time recovery | US$100 and more compute. Not proposed for the pilot. |

So: **US$25 to US$35 for Supabase**, plus the admin's host. Sources, read 24 Dec 2026: https://supabase.com/pricing and https://vercel.com/pricing. Pro includes 100,000 monthly users, 8 GB database, 100 GB files, 250 GB egress, 500 live connections (chat), 2 million function calls, and daily backups kept 7 days. The spend cap is on by default: at a limit the service is restricted, not billed. Leave it on and watch the usage page in the first week. A live connection is one phone with the app open at that moment: 500 at once are included, and each further 1,000 cost US$10 a month, only with the spend cap off.

**Backups hold the database only.** Photos, videos and payment pictures in storage are not in them, and a restore does not bring back a deleted file. After any restore run the checks (step 8) and look at cron, the Vault and the hooks before opening the app again.

## 1. Accounts and who has access

| Who | Step | It worked when |
|---|---|---|
| Owner | Two-step sign-in on supabase.com (Account, Security) and on the GitHub, Expo, Google, Apple, Cloudflare and Sentry accounts | each asks for a code at the next sign-in |
| Owner | An organisation for production on Pro, then "Require MFA" in its security settings. Only the owner is a member; add another person only with a need | the organisation's Team page shows MFA on every member |

## 2. The project

| Who | Step | It worked when |
|---|---|---|
| Owner | New project, name `commotion-prod`, region **South Asia (Mumbai), ap-south-1**, a long database password kept in the password manager | the project is "Active" |
| PM | In Project Settings, Data API: exposed schemas stay `public` and `graphql_public`, max rows 1000. **Never add `private`** | the page shows just these two |

## 3. Database from zero

| Who | Step | It worked when |
|---|---|---|
| PM, owner types the password | From the repository root, on `main`: `npx supabase link --project-ref <ref>` then `npx supabase db push`. Never `--include-seed` | `npx supabase db push --dry-run` answers that the remote database is up to date |
| PM | Link back afterwards: `npx supabase link --project-ref <caffe-dev ref>`, so no later push goes to production by habit | `supabase/.temp/project-ref` holds the test id |

The migrations make everything the database needs by themselves: the extensions (`postgis`, `pg_cron`, `pg_net`, `supabase_vault`), 18 cron jobs (in UTC), six private storage buckets (`community-pictures`, `person-photos`, `verification-videos`, `verification-pictures`, `chat-photos`, `payment-proofs`) with their policies, the Realtime policy for chat (messages are broadcast, so no table is added to a publication), and the Vault secret `banned_identity_key`.

**No sample data, ever (D105):** never run `supabase/seed.sql` or anything in `supabase/sample/`, and never add a row to `private.test_database`. No test cafés, names or accounts.

## 4. Vault

Owner, in the dashboard. Click by click: [SETUP-KEYS.md](SETUP-KEYS.md) C1.

| Name | What it holds | Who makes it |
|---|---|---|
| `project_url` | `https://<ref>.supabase.co` | Owner |
| `service_role_key` | the project's secret key (`sb_secret_...`) | Owner, copied from API Keys |
| `banned_identity_key` | scrambles banned sign-ins | the migration. Never change or delete it: banned people could sign up again. Copy it to the password manager |

Without the first two no push goes out and no file is erased.

## 5. Edge functions

PM, after `npx supabase login`. Each has the gateway's token check off, and checks for itself:

| Command (add `--project-ref <ref>`) | Who checks the caller |
|---|---|
| `npx supabase functions deploy delete-account --no-verify-jwt` | the function and the database: a fresh sign-in of the person |
| `npx supabase functions deploy send-pushes --no-verify-jwt` | the database: only the secret key can do anything |
| `npx supabase functions deploy chat-photo --no-verify-jwt` | the database checks the person's token |
| `npx supabase functions deploy payment-proof --no-verify-jwt` | the database checks the person's token |
| `npx supabase functions deploy community-photo --no-verify-jwt` | the database checks the person's token |

Not deployed while phone numbers are off: `send-sms` and `staff-add-customer`. It worked when the dashboard lists exactly these five.

Function secrets (Edge Functions, Secrets). `SUPABASE_URL` and the keys are there by themselves.

| Name | Value | Who, and what it waits for |
|---|---|---|
| `WEB_ORIGINS` | `https://thecommotion.app` | PM [domain] |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SERVICES_ID` | from the Apple account | Owner [Apple] |
| `APPLE_APP_ID` | `app.thecommotion` (not the staging id) | PM |
| `APPLE_PRIVATE_KEY` | the `.p8` file's text | Owner [Apple], secret |
| `EXPO_ACCESS_TOKEN` | optional, with Expo's enhanced push security on | Owner, secret |

Never set `EXPO_PUSH_URL` (tests only). Until the Apple values are there, deleting an account works but Apple's link is not ended.

## 6. Sign-in settings

In this order, so that nobody can slip in between. Owner, in Authentication; the PM reads it back.

1. **Hooks, Before User Created:** Postgres, schema `private`, function `before_user_created`, on. **First, before Google and Apple.**
2. **Email** provider: off. **Phone:** off. **Anonymous sign-ins:** off. "Confirm email": on (it matters if Email is ever switched on).
3. "Allow new users to sign up": on. "Allow manual linking": on.
4. **Google** [domain]: the same Google project as the test app. Add to the web client the redirect `https://<ref>.supabase.co/auth/v1/callback`; the production Android and iPhone clients for `app.thecommotion` ([SETUP-KEYS.md](SETUP-KEYS.md) A, E1; Play signs with its own key, so one more SHA-1 [Play]). Client IDs web first. Publish Google's sign-in screen, which is still on "Testing".
5. **Apple** [Apple]: Services ID and key as in [supabase/README.md](../supabase/README.md) "Google" and "Apple", with the domain `<ref>.supabase.co`. The secret lasts six months at most: put its end date in the calendar.
6. **URL configuration:** Site URL `https://thecommotion.app`. Redirect URLs, exactly these and no wildcard: `caffe://sign-in/return`, the account deletion page's full address [domain], `https://<admin address>/auth/callback`. **Not `caffe://**`** as on the test project, and no `localhost`.
7. **Tokens and sessions:** keep the defaults the code is built on: access token 3600 seconds, refresh token rotation on, no time limit or inactivity timeout on sessions (a counter phone or a member would be signed out).

No email goes out, so no SMTP is set up.

## 7. Realtime and the words

Owner. Realtime, Settings, **Allow public access: off** ([SETUP-KEYS.md](SETUP-KEYS.md) C5). Then the real list of refused words, and delete the stand-in (C7). The list never leaves the owner.

## 8. Check the server

PM. First, linked to production and on `main`, `npx supabase db push --dry-run` must answer that the server is up to date (then link back). Then paste [supabase/checks/hosted.sql](../supabase/checks/hosted.sql) into the SQL editor and run it. It changes nothing. Before step 10 only "production: the team has a member" may be `false`. Row 1 must say production; an empty `ok` means "not checked"; on production only row 2 is empty (which migration is applied). Then Advisors, Security and Performance: tables in `private` with row security and no policy are meant (closed), and so is leaked password protection off (there are no passwords). Keep the output's date and result in `docs/SESSIONS.md`.

What the file cannot see, and people forget: see "Only on the hosted side" below.

## 9. The store reviewers' test login (D120)

Production has **no** test login, no email sign-in and no password. The store build signs reviewers in to a **second project**, `commotion-review` (the app's hidden form, [sign-in.md](contracts/sign-in.md) "The hidden test login").

- Set it up as above with these differences: invented cafés and people only, never real names; one row in `private.test_database` (the "Sample data" mark shows); the Email provider on, Phone off, the hook on first; two accounts made under Authentication, Users, "Add user" (`reviewer@example.com` and `second@example.com`, confirmed), passwords kept by the owner. Do not run `supabase/seed.sql`.
- It needs steps 4 and 5 too: the two Vault secrets, so that the video of a reviewer's face is deleted, and the edge functions, all but `send-pushes`.
- Then run [supabase/review/load.sql](../supabase/review/load.sql) in the SQL editor, with the PIN of the counter phone typed in at the top. It leaves `test_logins` at `customer` and starts a job that keeps everything "on now" ([supabase/README.md](../supabase/README.md), "The review database"). Run it again before each submission and every ten days while a review is open.
- **It worked when** somebody signs in with seven taps in the build that is sent, and walks through section 4 of [STORE-LISTINGS.md](STORE-LISTINGS.md) with one phone.
- It has to answer for as long as a review takes. A free project can be paused after a week without use.
- It must not reach: production's address or data, the team, the admin, or verification checking (the database refuses those roles to a test login). It is the owner of one invented café there, and of nothing else.
- The project does not exist yet. It is needed before the first store review.

## 10. The first team account

Owner, after Google works and the admin runs: [SETUP-KEYS.md](SETUP-KEYS.md) C8 on the production project (`private.new_role_link('team', ...)`). The code works once, for 7 days, and whoever uses it joins the team. Then add the reviewer of verifications (the person signs in to the app once first): [supabase/README.md](../supabase/README.md) "Set up once per hosted project", step 3.

## 11. The admin website

| Needs | Value |
|---|---|
| A host that runs Next.js with a server, over https, for example `admin.thecommotion.app` [domain] | owner's choice, step 0 |
| Variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` | production's address and **publishable** key. Never a secret key |
| Its `/auth/callback` | in Supabase's redirect list (step 6) |

It worked when a team member signs in and sees the team's pages, and another Google account sees "not on the team". Details: [admin/README.md](../admin/README.md).

## 12. The app's production build

| Who | Step | It worked when |
|---|---|---|
| PM | EAS `production` environment holds `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_REVIEW_SUPABASE_URL`, `EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY` (step 9) and the file `GOOGLE_SERVICES_JSON` | `npx eas-cli env:list --environment production` names them |
| Owner | Firebase has the app `app.thecommotion`; Expo holds its FCM key, and Apple's push key [Apple] ([SETUP-KEYS.md](SETUP-KEYS.md) B, D) | Expo's credentials page shows both |
| PM | Sentry: a project, and its address in `SENTRY_DSN` in `app/app.config.ts` **before the build** ([native.md](contracts/native.md), "Crash reports") | a test crash arrives |
| PM | The site serves `apple-app-site-association` and `assetlinks.json` with the production ids [domain] ([native.md](contracts/native.md), "Ids and links") | a `/c/` link opens the app |
| PM | `npx eas-cli build --platform android --profile production`, and iOS [Apple] [Play] ([PREVIEWS.md](PREVIEWS.md)) | an app bundle and an iPhone build |

**Staging app against store app:** `app.thecommotion.staging` against `app.thecommotion`; the test project against production; takes preview updates against none (every change to the store app is a new build and a review); test logins against none; "Sample data" possible against never; the parts listed in `app/storeBuild.js` are not in the store version at all, until they are switched on ([store-build.md](contracts/store-build.md)).

## 13. Launch day

| Order | Step | Way back |
|---|---|---|
| 1 | Run the checks again; all true | fix before going on |
| 2 | Back up: a dump with `npx supabase db dump --linked` (link first, unlink after) | the daily backup |
| 3 | Team enters cafés, brands, staff and PINs, communities, first events in the admin. Nothing from the repository | pause a café or hide a community in the admin |
| 4 | Each café's counter phone is set up with the owner's code; one real scan and undo per café | the team signs the phone out |
| 5 | A test push to one team phone ([supabase/README.md](../supabase/README.md), "A test push") | `npx supabase functions delete send-pushes`; the in-app list goes on |
| 6 | Look for one day at: Authentication logs, function logs, cron (checks), Sentry, usage | a bad migration is fixed by a new one, never by editing; a bad app build by a new build, with the store roll-out paused |
| 7 | Release ([STORE-RELEASE.md](STORE-RELEASE.md) 8). A first version cannot go out in stages; updates can | a fixed build; for an update, halt the roll-out in the console |

Before launch, also: a WhatsApp help number (the button is hidden without one), and a way for a sole owner or organiser to reach the team to delete their account.

## Only on the hosted side

`supabase/config.toml` sets up the local stack and is **not** what production should copy. These exist only in the dashboard or the accounts, and no migration or check file sets them:

| Setting | Local file says | Production must be |
|---|---|---|
| Before User Created hook | not there | on (step 6) |
| Email sign-up | on, no confirmation | off; "Confirm email" on |
| Phone sign-in, SMS hook, test numbers | on | off, no hook, no test numbers |
| Google and Apple providers | off | on, with production ids |
| Manual linking | off | on |
| Site URL and redirect list | `127.0.0.1` | step 6 |
| Realtime public access | not set | off |
| Function secrets and deployed functions | phone ones | step 5 |
| Vault secrets `project_url`, `service_role_key` | none | step 4 |
| Refused words, team, reviewers | stand-in, none | real |
| Plan, spend cap, backups, MFA, region | none | steps 0 to 2 |
| Database network restrictions, SSL enforcement | off | SSL enforcement on; restrictions need a fixed address, leave off |

The same as the local file: anonymous sign-ins off, token 3600 seconds, refresh rotation on, schemas `public` and `graphql_public`, max rows 1000.
