# Supabase

Database schema, row-level security, seed and tests for Commotion. Hosted dev project: `caffe-dev` (Mumbai).

## Layout

| Path | What it is |
|---|---|
| `migrations/` | Schema changes, applied in order. Never edit one that has been pushed; add a new one. |
| `seed.sql` | Invented brands, cafés, one community with an event and three challenges, for local work. Applied by `supabase db reset`, not pushed to hosted projects. |
| `tests/` | pgTAP tests, run with `supabase test db`. |
| `sample/` | The script that writes the call for the sample data loader (see "Sample data"). |
| `load/` | The load test: an invented first year and the scenes played on it (see "Load test"). |
| `config.toml` | Local stack settings. |

## Local stack

Needs Docker running. From the repo root:

```
npx supabase start          # first run pulls the images
npx supabase db reset       # applies every migration from scratch, then the seed
npx supabase test db        # runs the pgTAP tests
```

The local URL and keys printed by `supabase start` are fixed local defaults, not secrets. Never commit the hosted project's keys or database password.

## Types for the app

After any migration, regenerate the app's database types with the local stack running:

```
cd app
npm run db:types
```

This writes `app/src/lib/database.types.ts`, used by the typed client in `app/src/lib/supabase.ts`. CI fails if the file does not match the migrations.

## Seeded staff

The seed gives Grove Coffee one owner and two baristas (D44), all invented:

| Name | Role | App account | Local PIN |
|---|---|---|---|
| Hina Saleem | owner | yes, `+923000000101` | 1111 |
| Bilal Ahmed | barista | no, counter phone only | 2222 |
| Sana Javed | barista | no, counter phone only | 3333 |

These PINs exist only in the local seed. Real PINs are set by the Commotion team and never written down in the repo.

## Making a local admin, owner or barista

No admin is seeded. To make an account locally, create a phone user through the local Auth admin API (the service role key comes from `npx supabase status`):

```
curl -X POST http://127.0.0.1:54321/auth/v1/admin/users \
  -H "apikey: <local service role key>" -H "Authorization: Bearer <local service role key>" \
  -H "Content-Type: application/json" \
  -d '{"phone": "+923000000001", "phone_confirm": true}'
```

The sign-up trigger creates the matching `public.users` row. Then, in the SQL editor (Studio at http://127.0.0.1:54323) or `psql`:

```
-- Commotion team member
insert into public.admins (user_id)
select id from public.users where phone = '+923000000001';

-- Owner of the seeded Juniper (owners need an app account)
insert into public.cafe_staff (cafe_id, user_id, display_name, role)
select 'c0000000-0000-4000-8000-000000000002', id, 'Owner name', 'owner'
  from public.users where phone = '+923000000002';

-- Barista at Juniper with no app account, then their PIN
insert into public.cafe_staff (cafe_id, display_name)
values ('c0000000-0000-4000-8000-000000000002', 'Barista name')
returning id;
insert into private.staff_pins (cafe_staff_id, pin_hash)
values ('<id from above>', extensions.crypt('4821', extensions.gen_salt('bf')));
```

From the app or admin site, an admin sets a PIN with `select public.set_staff_pin('<cafe_staff id>', '4821')`.

Use invented numbers such as `+92300000000x`. Never put a real person's number in the repo.

## Making someone an admin on caffe-dev (M2c)

From now on: a one-time link, see "One-time links, and the first member of the team". The SQL below is for accounts with a phone number.

The admin site (`admin/`) lets in only accounts listed in `public.admins`. It never creates accounts, so the person signs in to the Commotion app once first (any test number such as `+92 300 0000001` already works on caffe-dev). Then, in the caffe-dev dashboard, SQL Editor (it runs as `postgres`), replace the number and run:

```
-- Add a Commotion team member. Returns their user id, or no row if that number has no account yet.
insert into public.admins (user_id)
select id from public.users where phone = '+923000000001'
on conflict (user_id) do nothing
returning user_id;

-- Check who is on the team.
select u.phone, a.created_at from public.admins a join public.users u on u.id = a.user_id;

-- Take someone off the team.
delete from public.admins
 where user_id = (select id from public.users where phone = '+923000000001');
```

The admin site signs in with a code as well, so until WhatsApp is set up only the test numbers can sign in to it. Their codes are in the Supabase dashboard; ask the owner.

The admin site's Team page adds and removes members too. Through the API nobody can write `public.admins`.

Before using the admin against caffe-dev, push migrations `20261213130000_staff_pin_status.sql` and `20261213140000_counter_phone.sql` with `npx supabase db push`. Without the first, the staff list shows each PIN as "Unknown"; without the second, the café page cannot list counter phones.

## What the schema enforces (M2a)

- `users`: one row per auth user, created by trigger. Phone is E.164 `+923XXXXXXXXX` and changes only through Auth.
- `devices`: the phones a user has had, one active at a time. The check-in secret lives in `private.device_secrets`, which no client role can read, not even an admin through the API.
- `cafe_staff` (D44): role `owner` or `barista`, a display name for the counter phone's name list, and an optional link to the person's own account. Owners must have an account. Names are unique per café among current staff, ignoring case.
- Staff PINs: a 4-digit PIN per staff row, kept only as a bcrypt hash in `private.staff_pins`. No client role can read it. Admins (or the service role) set it with `public.set_staff_pin()`. Server code checks it with `private.check_staff_pin()`, which no client can call. A new PIN, or removing the person, ends their open shift at once. Removing them also deletes the PIN: somebody who comes back needs a new one. Five wrong PINs in a row block that person's unlock for 5 minutes (counter phone, M2c). Admins (or the service role) see who has a PIN, and when it was last set, with `public.staff_pin_status(cafe_id)` (M2c); it never returns the hash.
- `brands`, `cafes`, `cafe_staff`: written only by admins (or server code with the service role). `admins`: read by the team, written by one-time links and `team_remove_member` only. Owners cannot add or remove staff yet.
- Helpers for policies and server functions: `is_admin()`, `is_staff_at(cafe_id)`, `is_owner_at(cafe_id)`, `staff_cafe_ids()`. Each answers only about the signed-in caller and only counts staff rows linked to their account.
- Anyone, signed in or not, can read live cafés and the brands of live cafés. Staff can also read their own café when it is a draft or paused. Owners can read the names and roles of current staff at their café.

## Signing in with Google and Apple

By the owner's direction of 23 Dec 2026 (D120). What the app, the admin and the deletion page call is in `docs/contracts/sign-in.md`. The phone sign-in below stays in the repo, switched off.

### Three databases

| | Production | Test database (`caffe-dev`) | Review database |
|---|---|---|---|
| For | everybody | our own tests, sample data (D105) | the people who review the app at Apple and Google |
| Google and Apple | on | on | not needed |
| Email provider | **off** | on | on |
| Phone provider | **off** | on until `phone_codes` goes off | off |
| `phone_codes` | false | true for now | false |
| `test_logins` | `none` | `staff` | `customer` |
| Marked as a test database | never | yes | yes |

The last three are rows in the database, changed in the SQL editor:

```
select * from private.sign_in_settings;
update private.sign_in_settings set phone_codes = false;
update private.sign_in_settings set test_logins = 'customer';
```

A new database starts with both closed. One that is marked as the test database when the migration runs starts with phone codes on and `staff`.

### What the owner enters

Click by click it is in `docs/SETUP-KEYS.md`; this is the list of what has to be there, and why. Once for the test database and once for production: each has its own address, `<ref>.supabase.co`. The app id is `app.thecommotion`, and `app.thecommotion.staging` for the test app (D132).

**Google** (Google Cloud Console, Google Auth Platform)

1. Branding: the name Commotion, the support address, `thecommotion.app`, and the addresses of the privacy policy and the terms. Audience: External, then publish it.
2. Clients, of three kinds:
   - **Web application.** Authorised redirect address: `https://<ref>.supabase.co/auth/v1/callback`. Gives a client id and a secret.
   - **iOS.** One for each app id.
   - **Android.** One for each app id and signing key, by its SHA-1. Google Play signs with a key of its own, which is one more.
3. Supabase, Authentication, Providers, Google: on. Client IDs: the web one **first**, then the others, with commas. Secret: the web one's. **Skip nonce checks: on**, because Google's library for the app sends none.

**Apple** (developer.apple.com, Certificates, Identifiers and Profiles)

1. Both app ids with Sign in with Apple switched on.
2. A Services ID, for example `app.thecommotion.web`, for browsers and Android. Configure it: the app id `app.thecommotion`, domain `<ref>.supabase.co`, return address `https://<ref>.supabase.co/auth/v1/callback`. Both projects can go in one Services ID.
3. A key with Sign in with Apple. Download the `.p8` file: Apple gives it once. Keep it with the passwords, never in the repo. Note its key id and the team id.
4. Make the secret from the key, with the tool in Supabase's guide "Login with Apple" (it runs in the browser). **It lasts six months at most.** Put the date in the calendar: when it runs out, Apple sign-in on Android and the web stops. The iPhone's own sheet does not need it.
5. Supabase, Authentication, Providers, Apple: on. Client IDs: the Services ID **first**, then both app ids. Secret: the one just made.

**The rest of the Supabase dashboard**, Authentication:

| Where | Value |
|---|---|
| Sign In / Providers, "Allow manual linking" | on. "Add another sign-in" needs it. |
| Sign In / Providers, "Allow new users to sign up" | on |
| Auth Hooks, "Before User Created" | Postgres function, schema `private`, function `before_user_created` |
| URL Configuration, Site URL | `https://thecommotion.app` |
| URL Configuration, Redirect URLs | the app's address (`caffe://**` on the test project only; on production exactly `caffe://sign-in/return`), the deletion page's address, the admin's `/auth/callback` |

**Set the hook before the Email provider goes on.** The hook is what refuses a sign-up with an address, and whoever was banned. It does not run for an account added in the dashboard, which is how a test login is made.

No mail goes out, so Apple's private relay needs no set-up. If that changes, register the sending domain with Apple first, or nothing reaches a hidden address.

### The delete-account function

Deletes the account as the person, then ends its link with Apple, which Apple asks for. Nothing of Apple is stored: a deletion needs a fresh sign-in, and that gives what is needed.

```
npx supabase functions deploy delete-account --no-verify-jwt
npx supabase secrets set WEB_ORIGINS=https://thecommotion.app
npx supabase secrets set APPLE_TEAM_ID=... APPLE_KEY_ID=... APPLE_APP_ID=app.thecommotion APPLE_SERVICES_ID=app.thecommotion.web
npx supabase secrets set APPLE_PRIVATE_KEY="$(cat AuthKey_XXXXXXXXXX.p8)"
```

On the test database `APPLE_APP_ID` is `app.thecommotion.staging`.

Until the Apple values are set it deletes the account and answers `"apple": "not_revoked"`.

### One-time links, and the first member of the team

The team makes links for owners, baristas with an account, organisers, co-hosts and team members in the admin. A new database has no team yet. Sign in to the admin once, see "not on the team", then in the SQL editor:

```
select private.new_role_link('team', 'Who it is for');
```

Type the `code` it gives in the field on that page. It works once, for 7 days. Taking somebody off the team is a button on the admin's Team page.

### Bringing in new terms

```
insert into private.app_terms (version) values ('2027-03-01');
```

Everybody is asked at their next start of the app. `private.app_terms_acceptances` has who accepted which version, and when.

### Test logins

An address and a password, for the hidden form in the app. Made by hand in the dashboard: Authentication, Users, Add user, "Auto confirm user". Use an address nobody has, such as `test-owner@example.test`. The passwords stay with the owner, never in this repo.

- **On the test database** they may be owners, baristas, organisers and co-hosts, through a one-time link like anybody. Never on the team.
- **In the review database** they are customers, and the server refuses them every role. The exceptions are written by `review/load.sql`: the first account runs an invented community and owns one invented café.
- **In production there are none.** Its Email provider is off, and a production build signs this form in to the review database only.

### The review database

A second Supabase project with invented cafés and people only. **Never the sample data of the test database, which has real names (D105).**

1. Make the project, link it, `npx supabase db push`. Do not run `supabase/seed.sql`.
2. Email provider on, Phone provider off, the hook set. No team, no Google or Apple keys. The two Vault secrets `project_url` and `service_role_key` (without them the face video of a reviewer stays), and the edge functions `delete-account`, `chat-photo`, `payment-proof` and `community-photo`. Not `send-pushes`.
3. `insert into private.test_database default values;` in the SQL editor. The app then shows its "Sample data" mark.
4. Under Authentication, Users, "Add user", make `reviewer@example.com` and `second@example.com`, confirmed. The owner keeps the passwords. Other addresses go in the two settings at the top of the file.
5. Paste all of [`review/load.sql`](review/load.sql) in the SQL editor, type the PIN of the counter phone in the settings at the top (four digits, never in the repo) and run it. It fills the project, sets `phone_codes` false and `test_logins` `customer`, and starts the job `review-keep-fresh`.
6. Put the project's address and publishable key in the production build as `EXPO_PUBLIC_REVIEW_SUPABASE_URL` and `EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY`. The notes for both stores are in `docs/STORE-LISTINGS.md` section 4: the addresses, the passwords and the PIN go into the consoles.

**Run the file again** before each submission and every ten days while a review is open: it empties the project's tables and writes everything with fresh dates. Events run four weeks ahead, hangouts two (the server allows no more), and XP and challenges start again with each month. If a reviewer deleted an account, the file says which one to add again. It refuses a database that is not marked, holds the sample world, or has any other account.

The first account is verified, runs one invented community and owns one invented café, Ferrow; the file writes those two roles and then closes the door again. The server refuses it every other role. The second account is not verified.

**The job.** Reviewers have one phone, are in another country and try the app at any hour. So `private.review_keep_fresh()` runs every minute, on this project only. It keeps a friend at a café, a hangout and two events "on now", tonight's events tonight, an order whose punches can be shared, a request for the owner to answer, a friend's code (`review/friend-code.png`) the four digits of a customer at the counter (4827) and a guest's ticket for "Open table" (`review/ticket-code.png`). It lets the two accounts in to the hangouts they ask for, and approves their verification, a minute after they ask. It asks first whether the database is marked and without the sample world. See that it runs: `select status, return_message, start_time from cron.job_run_details where command like '%review_keep_fresh%' order by start_time desc limit 5;`. After the last review: `select cron.unschedule('review-keep-fresh');`.

**The ticket that lasts.** A ticket at the door runs out after 140 seconds and works once, on every database, and no function of the door was changed for the reviewers. The job writes one more row in `private.event_tickets`, with a later end, for one invented guest of an invented event, and lets that guest out again five minutes after a scan. The code and its picture are public. They are worth nothing elsewhere: the job is in no migration, and it refuses the test database and the live one (test 410 tries the code there, 330 here). `checks/hosted.sql` has a row for it, "tickets: each runs out in minutes", which fails on any other project that holds such a ticket.

**When an event or a table changes,** tests 178 and 330 run this very file and then do what the notes for the reviewers say. The file on the project is the copy last pasted: paste it again after a change.

### Locally

Put the ids and secrets in `supabase/.env` (see `.env.example`). Without them the stack starts and only those two buttons fail. The seed switches phone codes and test logins on.

## Phone sign-in (M2b), switched off

Replaced by Google and Apple. Everything here works only while `private.sign_in_settings.phone_codes` is true: with it off nobody signs up with a number, `send-sms` sends nothing, and adding a customer by phone answers `phone_off`. An account that has a number can still sign in with a test number until the Phone provider is switched off too.

Customers signed in with a +92 mobile number and a 6-digit code. Auth sends every code through the **Send SMS hook**, the edge function `functions/send-sms/`: WhatsApp Cloud API first (an authentication template with a copy-code button), then an SMS gateway (D20). No Pakistani gateway is chosen yet, so the SMS step is a placeholder that fails and logs clearly.

### Locally

1. Copy `supabase/.env.example` to `supabase/.env` (git-ignored) and set `SEND_SMS_HOOK_SECRET` to `v1,whsec_` followed by `openssl rand -base64 32`. Leave `SMS_DELIVERY_MODE=log`.
2. `npx supabase start`. Phone sign-in is on, with a 60 second resend interval and 6-digit codes.
3. The test numbers +92 300 0000001 to 0000003 never reach the hook and always take a fixed code. The local codes are under `[auth.sms.test_otp]` in `config.toml`. The hosted projects have other codes: they are in the Supabase dashboard; ask the owner, and never write them down in this repo.

4. Any other number goes through the hook. In `log` mode the function prints the code instead of sending it: `docker logs supabase_edge_runtime_caffe` shows `send-sms [log mode]: code for +92300*****99 is ...`.

The function never logs a full phone number, and logs a code only in `log` mode.

If `supabase start` fails pulling `postgrest:v17.1`, the CLI is reading the hosted project's versions from `supabase/.temp/`. Move that folder aside for the start, then put it back.

### Function tests

```
cd supabase/functions
deno test delete-account/ send-sms/ staff-add-customer/
```

Without Deno installed: `npx deno@2.5 test send-sms/ staff-add-customer/`, or `docker run --rm -v "$PWD:/fns" -w /fns denoland/deno:2.5.6 deno test send-sms/ staff-add-customer/`.

Code both functions use (the WhatsApp template call, the SMS gateway choice, number masking for logs) is in `functions/_shared/messaging.ts`.

### Hosted project (caffe-dev): steps for the PM

Nothing below has been applied to `caffe-dev`. Apply in this order after the PR is accepted.

1. **Push the migration:** `npx supabase db push` (adds `register_device` and `revoke_device`).
2. **Deploy the function:** `npx supabase functions deploy send-sms --no-verify-jwt`.
3. **Create the hook** in the dashboard: Authentication, Auth Hooks, Add hook, "Send SMS hook", type HTTPS, URL `https://vfnsrvfjghouoldjxmpr.supabase.co/functions/v1/send-sms`. Click "Generate secret" and copy it (it starts `v1,whsec_`).
4. **Set the function's secrets** (values are never committed):
   ```
   npx supabase secrets set SEND_SMS_HOOK_SECRET='v1,whsec_...'
   npx supabase secrets set SMS_DELIVERY_MODE=live SMS_PROVIDER=none
   npx supabase secrets set WHATSAPP_TEMPLATE_NAME=caffe_sign_in_code WHATSAPP_TEMPLATE_LANGUAGE=en WHATSAPP_API_VERSION=v23.0
   npx supabase secrets set WHATSAPP_PHONE_NUMBER_ID=... WHATSAPP_ACCESS_TOKEN=...
   ```
   Until WhatsApp is set up, leave the two WhatsApp values unset: test numbers still work, other numbers get a clear "could not send" error.
5. **Phone provider:** Authentication, Sign In / Providers, Phone: enable it, turn on "Enable phone signup", and set the rest as in "Hosted sign-in settings" below. With the Send SMS hook enabled, no SMS provider needs real credentials; if the dashboard insists on one, pick any and leave it unused.
6. **Same screen:** SMS OTP length 6, SMS OTP expiry 300 seconds, and the test phone numbers with codes made up for this project (format `number=code`, comma separated).
7. **Resend interval:** Authentication, Rate Limits or Providers, Phone: minimum interval between SMS 60 seconds.

`npx supabase config push` would also push these settings, but it pushes the whole `[auth]` section of `config.toml`, including local-only values (site URL, the local hook URL and the placeholder Twilio entry), so use the dashboard for now.

### Hosted sign-in settings

`config.toml` sets these for local work and CI. A hosted project has its own, set by the owner in the dashboard under Authentication:

| Setting | Value | Why |
|---|---|---|
| Phone confirmations | on | A number counts only once its code has been entered. |
| Email provider | off in production | On elsewhere for the hidden test login only. |
| Confirm email (Providers, Email) | on | An address counts only once its owner has opened the message. The database refuses a changed address on a Google or Apple account as well. |
| SMS code lifetime | 300 seconds or less | A code is used within a minute or two. |
| Messages per hour (Rate Limits) | the default until launch, then higher | At launch many people sign in at once. Raise it together with a captcha (Attack Protection), not before. |
| Test numbers | codes of the project's own, none in production | They sign in without a message. |

### WhatsApp template (owner, in WhatsApp Manager)

Create one message template:

- **Name:** `caffe_sign_in_code`
- **Category:** Authentication
- **Language:** English (`en`)
- **Code delivery:** Copy code (button text "Copy code")
- **Body:** Meta's fixed authentication text, "{{1}} is your verification code." Tick "Add security recommendation" ("For your security, do not share this code.") and set "Add expiry time for the code" to 5 minutes, the code lifetime above.

Authentication templates cannot have custom body text; Meta fills it in. The function sends the code as the body variable and as the copy-code button value.

### Devices (M2b)

- `register_device(platform)`: for the signed-in caller only. Creates a `devices` row and a 20-byte random check-in secret in `private.device_secrets`, and returns `(device_id, totp_secret)` with the secret in base32. This is the only time the secret leaves the database. The app keeps it in `expo-secure-store`. A person has one phone: registering revokes their earlier ones, as `revoke_device` does, so the counter refuses those codes. A phone that is offline learns nothing and its code is refused at the scan.
- `register_device_on_sign_in(platform)`: what the app calls right after signing in. The same, except that for a current owner of any café it does nothing and returns no row, because owners also sign in on the counter phone. An owner's phone registers with `register_device` when it first opens a code. A phone with counter mode on never calls it.
- `revoke_device(device_id)`: own devices only. Sets `revoked_at`, deletes the secret and removes the push token. Called at sign-out.
- Before it shows a code, the app reads its own row of `devices`. Once `revoked_at` is set it does not register again by itself: it says that the account is now used on another phone and offers to sign in again.

## Counter phone (M2c, D44)

A café's shared counter phone works with no user session. An owner sets it up once while signed in; after that the phone calls the counter functions as `anon`, authorised only by its secrets. Secrets and tokens are 32 random bytes, hex encoded, and stored only as SHA-256 digests in the private schema.

- `counter_devices`: one row per counter phone (café, the owner who set it up, last unlocked, revoked). Admins and the café's owners can read it; nobody writes it directly. The secret's digest is in `private.counter_device_secrets`.
- `make_counter_code(cafe_id)` and `use_counter_code(code)`: how a phone is set up now, with nobody signed in on it. The owner gets 8 signs on their own phone, good for 10 minutes and once; the counter phone sends them and gets its id and secret. The fifth wrong try ends the code. One code per café, kept as a digest in `private.counter_codes`.
- `register_counter_device(cafe_id)`: the way before that, for builds that are out. A current owner of the café, signed in. Returns `(counter_device_id, counter_secret)` once. The app keeps the secret in `expo-secure-store` and signs the owner out.
- `revoke_counter_device(counter_device_id)`: an owner of the café, an admin or the service role. Deletes the secret and ends any open shift on that phone.
- `counter_staff(counter_secret)`: the café name and its current staff (id, display name, role) for the name list. Nothing else.
- `counter_unlock(counter_secret, staff_id, pin)`: checks the PIN with `private.check_staff_pin()`. Returns a status: `ok` with a shift token (12 hours at most, kept as a digest in `private.staff_shifts`), `wrong_pin` with attempts left, `locked` with when it opens again, or `no_pin`. Five wrong PINs in a row lock that person for 5 minutes (`private.staff_pin_failures`). One open shift per phone: a new unlock ends the last.
- `counter_turn_off(counter_secret, staff_id, pin)`: an owner's PIN turns counter mode off on the phone itself. It checks the PIN with `counter_unlock`, so wrong ones count together, and then does what `revoke_counter_device` does. A barista gets `not_owner` and their PIN is not tried.
- `counter_shift(shift_token)` and `counter_lock(shift_token)`: who holds a live shift, and End shift. M3 and M4 staff actions take the shift token and resolve it with `private.live_shift()`, which also records who gave each punch.
- Errors the app tells apart by SQLSTATE: `CF001` the phone is not (or no longer) a counter, `CF002` not on this café's current staff, `CF003` the shift has ended, expired, or its staff member or phone was removed.

## Loyalty (M3)

Migration `20261213150000_loyalty_visits.sql`. Every change to visits, punches, rewards and XP runs in one server transaction inside the functions below. No client role can write any of these tables.

### The check-in pass (for M5)

The customer's phone shows a QR code whose text is:

```
caffe1:<device_id>:<code>
```

- `device_id`: the UUID `register_device` returned for this phone, lower case.
- `code`: the RFC 6238 TOTP of the secret `register_device` returned: HMAC-SHA1, 6 digits (keep leading zeros), 30 second steps from the Unix epoch. The secret is RFC 4648 base32 without padding; decode it to its 20 bytes for the HMAC key.
- It works offline: the phone needs only its clock and the secret in secure storage. Show a new code every 30 seconds.
- The server accepts the current step and one either side, for clock drift. A revoked device's passes are refused.
- Test vectors for the app (RFC 6238, secret `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ`, which is "12345678901234567890"): at 59 s the code is `287082`; at 1111111109 s `081804`; at 1111111111 s `050471`; at 1234567890 s `005924`; at 2000000000 s `279037`; at 20000000000 s `353130`.

### Tables

| Table | Holds | Clients read |
|---|---|---|
| `visits` | One per scan that counted: customer, café, staff member (from the shift), device, drinks, accepted code window, `event_id` (the event it marked attendance at, B2). `method` is `pass` (a scan: code window required) or `phone` (added by number: no code window, no device). Unique on `(user_id, code_window)`. An undone visit keeps its row with `undone_at` and `undone_staff_id`. | own; staff and owners with an account read their café's; admins all |
| `punch_ledger` | Append-only, in the order written (`id`). `+drinks` (`visit`) per visit, the extra punches of an event's perk (`event_perk`) in a row of their own, `-slots` (`card_full`) for each card that filled, with its reward, and for an undone visit an `undo` row reversing each of its rows (`reverses`, once each). | own; admins |
| `cards` | One per customer per brand (a chain shares it). `punches` is the cached ledger sum. `slots` is the running card's own number, from the brand at its first punch until it is full; null while the card is empty. | own; admins |
| `rewards` | One per full card: brand, issuing café, visit, reward text at the time, `expires_at` 90 days on. Redeemed: `redeemed_at`, `redeemed_cafe_id`, `redeemed_staff_id`. Voided by an undo: `voided_at`. Ready while not redeemed, not voided and not expired. | own; admins |
| `xp_ledger` | Append-only, unique on `(source, source_id)`: `visit` and `first_visit` keyed by the visit id, `event` and `challenge` by event or challenge, person and how often that award was undone, `undo` keyed by the id of the row it reverses. | own; admins |
| `season_totals` | Cached XP per customer per season, and `reached_at` for ties. | own; admins |
| `seasons` | One calendar month (Asia/Karachi) per city, created by the first XP of the month there or by the scheduler. Set when it closes: `closed_at`, `people`, `top_xp`. | anyone |
| `flags` | For the Commotion team: `large_order` (more than 10 drinks). | admins |
| `private.visit_results` | The first result of each visit, returned again for a repeat. | nobody |
| `private.add_customer_requests` | The counter phone's request id for each add by phone, per café, so a retry returns the first result. | nobody |
| `private.card_invites` | One row per number per brand per Asia/Karachi day: `sending`, `sent` (with the channel) or `failed`. | nobody |

Ledger rows cannot be changed or deleted, even by the service role; corrections are new rows. Deleting the auth user by hand removes its rows with it; `delete_my_account` moves the punches to an empty account instead (see Notifications and the account).

### Counter functions

All four are called by the counter phone as `anon` with the shift token from `counter_unlock`, like the M2c functions. All return JSON with a `status`; everything a barista can meet at the counter is a status. Errors by SQLSTATE: `CF003` the shift has ended, expired, or its staff member or phone was removed; `22023` drinks missing or below 1.

`staff_scan(shift_token, payload)` writes nothing.

| status | Also returns |
|---|---|
| `ok` | `customer.display_name` (or "Commotion member"), `card` (`brand_id`, `brand_name`, `slots`, `reward_text`, `punches`, `rewards_ready`, `rewards` [`id`, `reward_text`, `expires_at`]), `is_staff_here`, `already_recorded`, `max_drinks`, and for the result screen (migration `20261213170000_staff_scan_preview.sql`): `phone_masked` ("+92 300 ••• 4567", or null), `member_since` (when the card was made, or null), `xp_drinks_left` (drinks that still earn XP today at this café), `first_visit` (no live visit at this café yet), `new_card_slots` (of the card after this one), `last_visit` (`at` and `drinks` of the newest visit at this café in the last hour that was not undone, or null) and `redeemed_rewards` (ids of their rewards redeemed at this café in the last hour), by which a counter phone says what became of a try with no answer (migration `20270128160000_scan_last_visit.sql`), `event` (see The double punch below) |
| `invalid_pass` | `reason`: `format` (not a Commotion pass), `device` (unknown or revoked phone: ask them to sign in again), `code` (old code or screenshot: ask for a fresh one) |
| `code_used` | This code was already recorded at another café. |
| `undone` | This code was a visit here that was undone: ask for the next code. |

`staff_record_visit(shift_token, payload, drinks)` records one visit in one transaction, of one drink or more. It names no event: the server finds a double punch by itself (see The double punch below).

| status | Meaning |
|---|---|
| `recorded` | `repeat` false, `visit_id`, `customer`, `drinks`, `punches_added`, `rewards_created` [`id`, `expires_at`, `slots` of the card that filled], `card` (as in `staff_scan`, after the visit), `xp_added`, `xp` (`drinks`, `first_visit`), `event` (see The double punch below) |
| `recorded`, `repeat` true | The same code window again at this café: the first result unchanged, nothing written. |
| `invalid_pass` | As for `staff_scan`. Nothing written. |
| `code_used` | Recorded at another café already. Nothing written. |
| `undone` | This code was a visit here that was undone. Nothing written. |
| `staff_here` | The customer is current staff at a café of this brand. Nothing written. |
| `too_many_drinks` | More than the brand's `max_drinks_per_scan`, given as `max_drinks`. Nothing written. |

`staff_redeem_reward(shift_token, payload, reward_id)` redeems one reward from the scan's `card.rewards`. The pass proves the customer is at the counter. It does not use up the code, so after "Redeem free drink" or "Save it for later" the same scan records any drinks, which punch the new card.

| status | Meaning |
|---|---|
| `redeemed` | `reward` (`id`, `reward_text`, `redeemed_at`), `customer`, `card` after |
| `invalid_pass` | As for `staff_scan`. |
| `not_found` | No such reward, or it was voided when its visit was undone. |
| `not_this_customer` | The reward belongs to someone else. |
| `other_brand` | The reward is from another brand. |
| `already_redeemed` | `redeemed_at`, `cafe_id` and `cafe_name` of the redemption. |
| `expired` | `expires_at`. |

**The 4 digits of a reward** (board 10.5, migration `20270128120000_reward_digits.sql`) are for a code that cannot be scanned. They redeem nothing: they lead to the same screen as a scan, and only the barista's tap redeems.

`my_reward_digits(reward_id, device_id)`, for the signed-in customer's phone, gives the digits of one ready reward of their own: `{status: 'ok', digits, good_for, ask_again_in}`, both in seconds from now. They are good for 2 minutes. Asked again in their last 30 seconds it gives new ones, and the old ones work until they end. No other live code of the brand has the same digits, nor one that ended in the last 10 minutes. `{status: 'none'}` where the reward is not ready or not theirs, or where another phone has their code now.

`staff_scan_digits(shift_token, digits)`, for the counter phone:

| Answer | Meaning |
|---|---|
| as `staff_scan`, with `payload` and `reward_id` | `payload` is that customer's pass, made by the server: the counter hands it to `staff_redeem_reward` or `staff_record_visit` like a scanned one, so the same locks and limits hold. It works for 30 to 60 seconds, or up to 90 straight after an order. |
| `wrong_digits` | One answer for digits that never were, that ran out, of another brand, and of a reward that is used, ended or undone. |
| `wait` | 10 wrong ones on this counter phone in 15 minutes. `try_again_in`, in seconds. Scanning still works. |

The rows are in `private.reward_digits` and `private.digit_tries`, which no client reads. The job `commotion-reward-digits` clears them every 10 minutes.

**Who gave the punches** (board 10.3, migration `20270128130000_card_history_names.sql`, test 273). `my_visit_baristas()` gives the signed-in customer, for their own newest 200 visits, `visit_id`, `given_by` and `undone_by`: the first word of the name on the barista's badge, and null once their account is gone. The app reads the visits themselves from the table; `cafe_staff` stays closed to customers.

`staff_undo_visit(shift_token, visit_id)` takes back a visit, in one transaction.

| status | Meaning |
|---|---|
| `undone` | `visit_id`, `customer`, `punches_removed`, `rewards_voided` [ids], `xp_removed`, `card` after. When punches of the visit were shared, also `shared_back` and `shared_kept`. |
| `not_found` | No such visit. |
| `other_cafe` | Recorded at another café, even of the same brand. |
| `already_undone` | `undone_at`. |
| `too_late` | Recorded more than 10 minutes ago. |
| `not_latest` | The customer has a later visit at a café of this brand. |
| `reward_used` | A reward its punches went into has been redeemed. |

Every refusal and every repeat writes nothing.

Rules they apply:

- **Punches:** one per drink on the brand's card. A full card becomes a reward that expires in 90 days, and the extra drinks start the next card, so one order can make several rewards. A started card keeps its number of slots when the brand's `card_slots` changes; the next card takes the number of that moment. Every punch goes through `private.punch_card`.
- **Rewards:** redeemed at any café of the brand (D48), once, before they expire. The free drink adds no punch and no XP.
- **XP:** 10 per drink. Per customer, per café, per Asia/Karachi day, only the first 2 live check-ins with drinks earn, and across them only 3 drinks. +40 for a first visit to a café: paid when the customer has no other live visit there. XP goes to the season of the café's city.
- **Repeats:** a code window is one visit. The customer's lock (shared by record, redeem and undo) makes parallel retries wait and then return the first result.
- **Undo:** reverses the visit's punch and XP rows with new rows, voids its rewards, puts the card back (with the slots it had), and recomputes each season total it touched (a total back at 0 is removed; otherwise `reached_at` returns to the last XP that stands). The customer is then exactly as if the visit never happened, including the daily caps and a later first-visit bonus. Its code window stays used, and any flag it raised stays. Punches the customer shared come back from the friends; see "Friends and shared punches".
- **Staff:** current staff of any café of the brand cannot earn on its card, so they are refused at every café of the brand.
- **Trust:** a visit of more than 10 drinks adds an open `large_order` flag.

### Adding a customer by phone

Spec: Flows, "Joining at the counter". Migration `20261213160000_add_customer_by_phone.sql` and the edge function `staff-add-customer`.

The counter phone calls the function (not an RPC), with no user session:

```
POST /functions/v1/staff-add-customer
{ "shift_token": "...", "phone": "0300 1234567", "drinks": 2, "request_id": "<uuid made once per tap>" }
```

Send a new `request_id` for each tap of "Send invite" and the same one when retrying that tap. The answer is `200` with a `status`, or an error: `401` with `error.code` `CF003` (the shift has ended), `400` `bad_request`, `502` `account_failed` or `500` `server_error` (try again).

| status | Meaning |
|---|---|
| `added` | `repeat`, `visit_id`, `customer.phone` (the number typed, as +92; never the account's name), `drinks`, `punches_added`, `rewards_created`, `card`, `xp_added`, `xp` (`drinks`, `first_visit`), `invite_sent` |
| `added`, `repeat` true | The same request id again at this café: the first result, nothing written or sent. |
| `undone` | A repeat of a request whose visit was undone since. |
| `invalid_phone` | Not a Pakistani mobile. Takes +92, 0092 or 92, then an optional 0, then 10 digits from the 3; spaces, dashes, dots and brackets are ignored. |
| `staff_here` | The number is current staff at a café of this brand. |
| `has_app` | The number's account is signed in on a phone. Scan their pass instead: the pass proves they are at the counter. |
| `too_many_drinks` | More than the brand's `max_drinks_per_scan`, given as `max_drinks`. |

What happens, in order:

1. `staff_add_customer_check` (SQL) checks the shift, the number, `staff_here`, `has_app` and the drinks. Nothing is created before it passes.
2. If the number has no account, the function creates the auth user with the admin API: phone `923001234567`, not confirmed. The auth trigger makes `public.users`. When the customer later signs in with that number and a 6-digit code, it is the same account and the card is there.
3. `staff_add_customer` (SQL) checks everything again under the customer's lock, then records the visit through the same code as `staff_record_visit`: punches, rewards, XP caps, first-visit bonus and the large-order flag. The visit has `method` `phone`. It can be undone like any visit.
4. If this is the first add of the number for this brand today, the function sends the invite: WhatsApp template `caffe_card_invite`, then the SMS gateway. At most one message per number per brand per Asia/Karachi day; a failed send sent nothing, so a later add that day tries again. If it fails or `INVITE_LINK_URL` is not set, the customer is still added and `invite_sent` is false.
5. `staff_add_customer_invited` (SQL) records whether it went, so a repeat says so too.

The three SQL functions are for the service role only. Locally, `SMS_DELIVERY_MODE=log` prints the invite instead of sending it.

### WhatsApp template for invites (owner, in WhatsApp Manager)

- **Name:** `caffe_card_invite`
- **Category:** Utility
- **Language:** English (`en`), the same as `caffe_sign_in_code`
- **Body:**
  ```
  Commotion: {{1}} gave you a punch card. Sign in to the Commotion app with this number to see it: {{2}}

  You are getting this because you gave your number at the counter.
  ```
- **Samples for review:** {{1}} `Grove Coffee`, {{2}} the `INVITE_LINK_URL` value.

Meta refuses a body that starts or ends with a variable, which is why it opens with "Commotion:" and ends with a fixed line. The SMS fallback sends the same words without the last line.

### Hosted project (caffe-dev): for the PM

After merge:

1. **Push the migrations:** `npx supabase db push`. No seed change.
2. **Deploy the function:** `npx supabase functions deploy staff-add-customer --no-verify-jwt` (the counter phone has no user session; the shift token authorises it). Redeploy `send-sms` too, since its code now imports `_shared/messaging.ts`: `npx supabase functions deploy send-sms --no-verify-jwt`. Its behaviour is unchanged.
3. **Set the invite link:** `npx supabase secrets set INVITE_LINK_URL=https://...` (the store listing or a landing page until deep links in M9). The WhatsApp secrets set for `send-sms` are reused. Until the template is approved, invites fail and `invite_sent` is false; customers are still added.
4. **Template:** submit `caffe_card_invite` as above.

## Leaderboard and seasons (C4)

Boards 11.1, 11.5 and 11.6. Migrations `20261222220000_leaderboard_seasons.sql` and `20261223120000_hidden_on_board.sql` (D108). Nothing here changes XP. A season is named by its city and its month, "2026-12".

| Table | Holds | Clients read |
|---|---|---|
| `season_results` | Each person's final place, frozen when the season closes: `rank`, `xp`, `cafes`, `events`, and `seen_at`, the only column that changes later. | own; admins |

| Function | Who | Answers |
|---|---|---|
| `season_board(p_city, p_season default null)` | signed in | `season`, `city`, `starts_at`, `ends_at`, `closed`, `people`, `top` (places 1 to 3), `you` (`name`, `hidden`, `rank` or null with no XP, `xp`, `ahead`), `above`, `below`, `list` (up to 49 places above you, you, and 50 below, without the top three). A place is `rank`, `name`, `xp`, `you`, `hidden`; a hidden person's has no `name`. Null season means this month; null answer means no such season. |
| `my_past_seasons(p_city)` | signed in | `best_rank`, `joined_on`, `current`, and `seasons`, newest first: `season`, `city`, `starts_at`, `ends_at`, `rank`, `xp`, `people`, `top_xp`, `top`, `cafes`, `events`, `before` (the month directly before, or null), `best`, `seen`. |
| `season_result_to_open(p_city)` | signed in | The month that ended last, if you have a result for it and have not seen it; otherwise null. |
| `mark_season_result_seen(p_city, p_season)` | signed in | True the first time, then false. |
| `set_hidden_from_boards(p_hidden)` | signed in | The setting. |
| `close_ended_seasons()` | service role | How many it closed. Freezes the results of every ended season and opens this month in every city with a live café or an earlier season. Safe to call twice, and late. |

- **Order:** most XP first; ties to the earlier `season_totals.reached_at`.
- **Hidden people** keep their place and are counted, in closed seasons too (D108). To everyone else their row is `rank`, `xp` and `hidden: true`, with no name or id; they see their own row as themselves. The setting as it is now decides. `private.season_ranking` says who is where, `private.board_place` what a row gives away.
- **Closing** waits 10 minutes after the month ends, because a visit can be undone for 10 minutes. The daily job calls `close_ended_seasons()` (see "The scheduled jobs").
- `ends_at` is the first moment of the next month, not the season's last minute.

### The scheduled jobs (D110)

Migrations `20261223170000_daily_job.sql`, `20261223210000_scheduled_jobs.sql` and `20261224140000_review_followups.sql`, and `20261225100000_flag_queue.sql` `20261226110000_erase_accounts.sql` and `20270123120000_check_in_keeping.sql` for the last five steps, tests 31, 35, 50, 71 and 72. `pg_cron` runs the daily job as eleven schedules, a step each and so a transaction each, and one more every 15 minutes. Times are UTC, with the time in Lahore beside them:

| Name | When | What it runs |
|---|---|---|
| `commotion-daily-close-seasons` | 19:15 (00:15) | `private.daily_step('close_seasons')`: `close_ended_seasons()`. |
| `commotion-daily-open-month` | 19:18 (00:18) | `private.daily_step('open_month')`: this month's season in every city with a live café, and on the last day of a month the next month's too, so the first scans of a month find it there. |
| `commotion-daily-cafe-scores` | 19:21 (00:21) | `private.daily_step('cafe_scores')`: `private.refresh_cafe_scores()`, because a review weighs less as it ages. |
| `commotion-daily-old-notifications` | 19:24 (00:24) | `private.daily_step('old_notifications')`: `delete_old_notifications()`, what is older than 30 days. |
| `commotion-daily-rewards-ending` | 7:00 (12:00) | `private.daily_step('rewards_ending')`: tells each person whose unused reward ends in 7 days, once per reward. At noon, because its push goes at once. |
| `commotion-daily-season-ending` | 19:30 (00:30) | `private.daily_step('season_ending')`: tells each person with XP that the season ends in 2 days, once per season. |
| `commotion-daily-find-flags` | 19:33 (00:33) | `private.daily_step('find_flags')`: `private.find_flags()`, the patterns looked for once a night for the team's queue (`team_flags()`): one barista and one customer on 5 of the last 7 days, late check-ins at an event, an organiser's colleagues at an event. |
| `commotion-chat-clean` | 19:38 (00:38) | `private.clean_chats_job()`: `private.clean_chats()`, what of the chats is past its time. In the log as `clean_chats`. |
| `commotion-daily-removed-page-parts` | 19:34 (00:34) | `private.daily_step('removed_page_parts')`: `private.forget_removed_page_parts()`, photos and answers that people took off their own page 30 days ago. The files go on the list of `erase_files`. |
| `commotion-daily-erase-accounts` | 19:36 (00:36) | `private.daily_step('erase_accounts')`: erases for good the accounts that were deleted 30 days ago. One that fails is named in the log by its archive's id, and the others still go. |
| `commotion-daily-erase-files` | 19:39 (00:39) | `private.daily_step('erase_files')`: asks the storage service to delete their files, and looks whether the ones of last night are gone. |
| `commotion-share-flags` | 19:42 (00:42) | `private.share_flags_job()`: `private.find_share_flags()`, two patterns in shared punches for the team's queue. In the log as `find_share_flags`. |
| `hangouts-cleanup` | 19:45 (00:45) | `private.clean_hangouts_job()`: `private.clean_hangouts()`, writes down requests that lapsed and deletes each place 30 days after the start. In the log as `clean_hangouts`. |
| `commotion-daily-old-check-ins` | 19:48 (00:48) | `private.daily_step('old_check_ins')`: `private.delete_old_check_ins()`, what is older than 30 days. |
| `commotion-daily-find-check-in-flags` | 19:51 (00:51) | `private.daily_step('find_check_in_flags')`: `private.find_check_in_flags()`, one person's check-ins at many cafés, for the team's queue. On its own, so that a failure takes no other flag of that night with it. |
| `commotion-daily-old-reports` | 19:54 (00:54) | `private.daily_step('old_reports')`: `private.forget_old_reports()`, reports of every kind in `private.people_reports` and warnings in `public.flags`, a year after the answer. |
| `commotion-daily-former-staff` | 19:57 (00:57) | `private.daily_step('former_staff')`: `private.forget_former_staff()`, "Former staff" for whoever has no account and left 12 months ago. |
| `commotion-quarter-hour` | every 15 minutes | `private.quarter_hour_job()` |

The 15-minute job:

1. `lapse_requests`: `lapse_event_requests()`, the requests a café did not answer in 48 hours. The organisers and co-hosts are told, once per request (`20261223220000_lapsed_request_notice.sql`), unless it lapsed more than a day ago. A new time or café that lapses leaves the event as it was.
2. `events_soon`: reminds the people going, 3 hours before an event, once per event. Who got a place in those 3 hours is not reminded, but is told of the place as always.
3. `hangouts_soon`: reminds the starter and who is going, 2 hours before a planned hangout, once for each day it stands on.
4. `friend_notices`: deletes "started a hangout" of hangouts that are over. Nobody reads those any more already.

Days are days in Lahore. A late run still tells, with the days that are left ("ends in 6 days"). The notices are rows of `notifications`, whatever the person's switches say; the daily ones are written just after midnight, so a sender of pushes should wait for the morning. Rewards need no step to expire: every read compares `expires_at` with the time.

A step that fails is undone on its own and the others still run. Running twice, or after days without a run, ends in the same state. In the SQL Editor (as `postgres`):

```
-- The last daily runs: one row per step, error empty when it went well.
select * from private.daily_job_log order by id desc limit 15;

-- Only what failed. The 15-minute job writes nothing else here.
select * from private.daily_job_log where error is not null order by id desc;

-- Whether it started at all. A run cut off as a whole says why here and has no rows above.
select start_time, status, return_message from cron.job_run_details
 where jobid = (select jobid from cron.job where jobname = 'commotion-quarter-hour')  -- or a name above
 order by start_time desc limit 10;

-- Run one now: a step, or all eleven in one transaction. The 15-minute job returns only the steps that
-- failed, so no rows is good.
select * from private.daily_step('cafe_scores');
select * from private.daily_job();
select * from private.quarter_hour_job();

-- Stop one. To start it again, run the last statement of its migration.
select cron.unschedule('commotion-daily-cafe-scores');
select cron.unschedule('commotion-quarter-hour');
```

## Communities and events (B1)

Tables: `communities`, `community_roles`, `community_members`, `events`, `event_rsvps`. Nobody signed out reads any of them.

| Table | Who reads | Who writes |
|---|---|---|
| `communities`, `community_roles` | anyone signed in | admins |
| `community_members` | your own row | you, for yourself: join (insert) and leave (delete). An organiser or co-host cannot leave: the delete changes no row. |
| `events`, `event_rsvps`, `event_attendance` | admins. A row says which café it is, so everyone else asks a function | admins for `events`, and the event functions below |

A community has at most three rows in `community_roles`. The count of members is a computed field, selected beside the row: `communities?select=*,member_count`. `going_count` and `places_left` of an event are for server functions only; the app has them in `event_page`.

**Showing your name** is one answer per person, on their own `users` row, and counts for every community and event.

| State | `show_name_asked` | `show_name` |
|---|---|---|
| Not asked yet, counts as hidden | false | false |
| Hidden | true | false |
| Shown | true | true |

To answer, update both columns. Changing `show_name` alone also counts as an answer; saving the value it already has does not. Once asked, a person stays asked.

`event_shown_going(event_id)` and `community_shown_members(community_id)` return `user_id` and `name` for the people who show their name, in the order they joined. Everyone else is only in the counts.

`rsvp_going(event_id)` and `rsvp_cancel(event_id)` lock the event, then return `{"status", "going": n, "places_left": n}`. `status` is `going`, `cancelled`, `pending` (an event that needs approval) or `waitlist` (a full event), which also has `position`. Calling either twice gives the same result.

| Error | Meaning |
|---|---|
| `42501` | Not signed in |
| `P0002` | No such event |
| `CF011` | Going only: the event is not confirmed |
| `CF012` | The event has started |
| `CF014` | Cancel only: there is nothing to give up |
| `CF015` | Going only: the organiser declined this person |

### Who sees an event, and who may come

Migrations `20261230100000` to `20261230150000`. The whole of it is in `docs/contracts/events-access.md`; read it before you write a function that touches events.

- **Never say where an event is to somebody who is not verified.** Ask `private.event_access(user, event)`: `full`, `locked` (title, community, day and `private.shown_area(event, access)`: the neighbourhood where it can mean three active cafés or more, else its group, else the city) or `none` (as if there were no such event). Ask `private.may_attend(user, event)` before you give anybody a place.
- **For a list, ask once who looks:** `private.event_viewer_of(user)`, then `private.audience_access_of(viewer, event)` for each event that is not withdrawn and whose community is not hidden, and `private.event_item_of(viewer, event, access)`. The functions that take a person's id are these underneath, and ask again for every row (migration `20270302130000_lighter_events.sql`, test 315).
- Read events with `community_events`, `event_page` and `my_events`. Take a walk-in place with `walk_in`.
- An event is `open` or for `women`. `approval` and `walk_ins` are apart from that.

### The life of an event (C6)

Migration `20261223100000_event_life.sql`. Its comments give each function's rules and result.

| Who | Functions |
|---|---|
| Anyone signed in | `rsvp_going`, `rsvp_cancel`, `event_button(event_id)`, `my_rsvps()` |
| Organisers and co-hosts | `organiser_events(community_id)`, `post_event(...)`, `propose_event(...)` for older builds, `change_event(event_id, ...)`, `cancel_event(event_id, reason, scope)`, `event_join_requests(event_id)`, `answer_join_request(event_id, user_id, answer)` |
| The café's owner, own phone | `owner_event_requests(cafe_id)`, `owner_event_request(event_id)`, `owner_answer_event(event_id, accept, reason)` |
| An owner's shift on the counter phone | `counter_event_requests(shift_token)`, `counter_event_request(shift_token, event_id)`, `counter_answer_event(shift_token, event_id, accept, reason, perk)`: `perk` is `none` or `double_punch`, saved with an acceptance on every event it accepts; left out, the perk stays as it is |
| Service role | `lapse_event_requests()` |

- **Refusals** raise with the app's own word for the reason in `DETAIL` (`error.details` in supabase-js), for example `locked` or `not_owner`. The migration lists them by SQLSTATE.
- **Requests to a café** are rows of `event_requests`, which only admins read. A new time or café for a confirmed event is a request too, and the event stands as it was until the café says yes. Only a café with a punch card is asked: at one without, an event is posted and moved at once and has no row there (`docs/contracts/posting-events.md`).
- **Lapsing** does not wait for a job: a request past `answer_by` reads as lapsed and cannot be answered. `lapse_event_requests()` only writes it down, every 15 minutes. An event with status `requested` and no open request counts as lapsed.
- **Every write holds the event's row**, so two taps are counted one after another. The waitlist order is `queued_at`.

### Who came to an event, and the double punch (piece 5b)

`event_attendance` has one row per person per event: `how` (`scan` or `hand`), `set_by` (the host) and `created_at`. Only the hosts write it, with their own phones, at any café (`docs/contracts/door.md`). It hangs on no visit: nothing at a counter makes one or takes one away, and it gives no XP and no punches.

**The double punch.** Migration `20270302100000_counter_double_punch.sql`, tests 305 and 306. A café with a punch card can give it at an event (`private.event_perks`). The counter asks nothing and chooses nothing: `staff_record_visit` finds it.

- **Who:** a guest whose ticket was scanned at the door. Marked by hand gives none.
- **When:** from the scan to the end of the event, at the café of the event, also after midnight.
- **What:** the guest's first 3 drinks get 2 punches each, over as many orders as it takes. An order of 5 is 8 punches; 2 and then 2 are 4 and 3. After that a drink is one punch. At two events of one café at the same time, the one that ends first goes first, and one order takes from one event.
- **How it is counted:** `visits.event_id` is the event an order took doubled drinks from, and the extra punches are `event_perk` in `punch_ledger`, one for each doubled drink. `private.doubled_left(event, person)` is 3 less those of the orders that stand. So an undo gives the drinks back, and leaves who came.
- **Two orders at the same moment** wait for each other on the card's row, so together they never double more than 3.
- **Not touched by it:** XP, challenges, `max_drinks_per_scan` and the `large_order` flag count drinks. Of the extra punches none can be shared (`docs/contracts/friends.md`).

`staff_scan` answers `event`: `{ "id", "title", "community_id", "community_name", "kind", "mark", "doubled_left": 3 }` while the next drink of this customer would be doubled, else null. `mark` is the path of the community's picture, or null.

`staff_record_visit` answers `event`: `{ "title", "doubled": 3, "bonus_punches": 3 }` when this order was doubled, else null. `punches_added` has the extra ones in it. A repeat of a code answers as the first time. Fewer than 1 drink is error `22023`.

### Requests for a community

A signed-in person asks for a community in the app (`20261224170000_community_requests.sql`): `submit_community_request(name, kind, about, link, people, often)`, `my_community_request()` and `withdraw_community_request()`. Requests are in `private.community_requests` and are never deleted: a withdrawn one keeps its row. The team answers within 7 days with `team_community_requests()`, `team_approve_community_request(...)` and `team_decline_community_request(request_id, reason, broke_rules)`, and the sender gets a notice. Approving makes the sender its organiser, with or without a phone number (`20270215110000_approve_request_without_phone.sql`, test 321).

**How often in a day.** The trigger `limit_per_day` (`20270113100000_security_review.sql`, test 170) counts what a person sends, in `private.chat_counts`, and refuses past the limit with `CF122` `day`: 5 requests for a community, 60 requests to cafés (a repeating proposal is up to four), 50 reports of people and 50 of reviews, 100 blocks and 100 hides. `start_payment_proof` allows 30. The numbers are the trigger's arguments. What the server writes itself is not counted, nor what goes back with an account.

| Error | Meaning |
|---|---|
| `22023` | `name`, `kind`, `about`, `people` or `often` is missing, too long or not a kind |
| `CF060 name_taken` | a listed community has this name, whatever its capitals and spaces |
| `CF061 bad_link` | not an Instagram or WhatsApp group link |
| `CF062 already_waiting` | one request at a time |
| `CF063 already_organiser` | organisers and co-hosts ask the team for a second community |
| `CF064 not_allowed` | an earlier request was declined for breaking the rules |

### Adding a community and an event by hand

The admin site creates communities and sets their organisers, and organisers propose events in the app. By hand, use the SQL Editor (it runs as `postgres`). Organisers need an account first. A role does not make someone a member, so add both.

The admin site uses two functions from `20261224100000_team_communities.sql`, for admins and the service role: `team_add_organiser(community_id, phone, role, display_name)` finds the person by their +92 number and also makes them a member; `team_remove_organiser(community_id, user_id, last_ok)` leaves them a member and refuses the last one unless `last_ok` is true. `DETAIL` says why they refuse: `not_found`, `no_account`, `already_runs`, `three_already`, `last_one`.

```
with c as (
  insert into public.communities (name, slug, kind, tag, area, often, about)
  values ('Name', 'name-in-the-link', 'Book circle', 'Books', 'Gulberg III', 'Every Thursday', 'About text')
  returning id
), u as (
  select id from public.users where phone = '+923000000001'
), r as (
  insert into public.community_roles (community_id, user_id, role, display_name)
  select c.id, u.id, 'organiser', 'Name on the page' from c, u
)
insert into public.community_members (community_id, user_id) select c.id, u.id from c, u;

insert into public.events (community_id, cafe_id, title, description, starts_at, ends_at, capacity, status)
values ('<community id>', '<cafe id>', 'Title', 'What happens', '2027-01-07 19:00+05', '2027-01-07 21:00+05', 12, 'confirmed');
```

`tag` is one of Books, Running, Games, Writing, Poetry. `status` is `requested` unless you say `confirmed`.

## Challenges (C5)

Migration `20261222230000_challenges.sql`. A challenge belongs to one season (one city, one month) and is a kind plus params. It pays its XP once per person.

| Kind | Params | One step is |
|---|---|---|
| `neighbourhoods` | `goal` | a café in a neighbourhood (`cafes.area`) not visited yet during the challenge |
| `new_cafes` | `goal` | a café this person had never visited |
| `early` | `goal`, `before_minutes` | a day with a check-in before that many minutes after midnight, Asia/Karachi |

`goal` is 1 to 31 and `before_minutes` 1 to 1440.

| Table | Who reads | Who writes |
|---|---|---|
| `challenges` | anyone signed in | the team, through the two functions below |
| `challenge_progress` (`done`, `completed_at`, `xp_paid`) | your own rows | nobody directly, only a visit or its undo |

- **A visit** moves the person's running challenges in the café's city, in the same transaction (`private.update_challenges`). Progress is counted from live visits, so a refused visit, staff at their own café included, moves nothing. The daily XP caps do not limit challenges and challenge XP does not use them up.
- **Paying:** one `xp_ledger` row, source `challenge`, `source_id` challenge, person and how often the award was undone, on the visit that completed it. `staff_record_visit` then also returns `challenges` [`id`, `title`, `xp`] and `xp.challenges`, included in `xp_added`. Without a completed challenge the result is unchanged.
- **Undo** counts again without the visit. If the goal is no longer reached the XP goes back too, also when a later visit had completed it, and `xp_removed` includes it.

| Function | Who | Returns |
|---|---|---|
| `create_challenge(city, kind, params, title, short_title, xp, starts_at, ends_at)` | admins, service role | The id. The dates may be left out: from now to the end of the season. Not in the past, and within one season. |
| `team_challenges()` | admins, service role | This month's and later challenges, on or off, with how many people finished each. |
| `set_challenge_active(challenge_id, active)` | admins, service role | Nothing. Off: nobody moves in it, and only people who completed it still see it. |
| `my_challenges(city)` | signed in | This month's list for board 11.3: `season` ("2026-12"), `city`, `starts_at`, `ends_at`, `xp_earned`, `challenges` in the board's order. |
| `challenge_detail(challenge_id)` | signed in | One of those with `steps` (`n`, `key`, `cafe_id`, `cafe_name`, `area`, `at`) and `cafes` (`cafe_id`, `name`, `area`, `done`, `counts`), or null. |
| `my_challenge_cafes(city)` | signed in | For the map: `cafe_id`, `challenge_id`, `short_title`, `steps_left`, one row per café and unfinished challenge. |

Errors: `42501` not signed in or not on the team, `22023` something not allowed in a new challenge, `P0002` no such challenge.

The admin site has no page for this yet. In the SQL Editor, run both lines together:

```
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
select public.create_challenge('Lahore', 'early', '{"goal": 4, "before_minutes": 540}',
  'Check in before 9 am 4 times', 'Check in before 9 am 4 times', 80);
```

## A café with or without a punch card

Migration `20270119100000_cafe_card.sql`, tests 191 and 192. Every café in the city can be on the map; only some have a punch card. Two columns of `cafes` say so:

- **`status = 'live'`: people can see it.** Map, lists, search, its page, reviews, ranks and popularity, somebody's home neighbourhood, and the place of a hangout.
- **`has_card`: it has a punch card.** Punches, rewards, staff and owners, counter phones, challenges and seasons ask for it as well. An event can be at any active café: one with a card is asked, at one without the event is live at once (`docs/contracts/posting-events.md`). `card_since` is the day it got the card: "New" on the map is the first 30 days from then.

`brand_id` may be null without a card; with one the check `cafes_card_needs_brand` asks for it. `card_since` is stamped when the card is given, or when a café with a card goes live for the first time. Give it yourself in the same statement for another date. **A café is added without a card unless `has_card` is true in the insert.**

Without a card:

- A barista, an owner, a counter phone or a role link is refused with `55000 no_card`.
- When a card is taken away, nothing is deleted. The counter phone answers `CF001` and an open shift `CF003`, the owner's area is closed to its owner, and an unused role link reads as withdrawn. All of it works again when the card is back. Cards people hold stay in their wallets, and events that were confirmed stay: cancel those first.
- `private.names_place` and the check on a hangout's title know the café by its name, its short name and its street. **Join `brands` with a left join wherever a café may have no card:** an inner join gives no row, and then a title that names the café would reach people who may not know the place.
- `private.area_tells` counts every café on the map, with a card or without, by the rule of hangouts: events are at all of them.

## Check in, and friends at a café

Migrations `20270123100000_check_ins.sql`, `20270123110000_check_in_reviews.sql`, `20270123120000_check_in_keeping.sql` and `20270123130000_counts_by_day.sql`, tests 215 to 222. The contract is `docs/contracts/check-in.md`.

- **Where a person is, is said in one place:** `friends_at_cafes()`. No other function's answer has it, no team page has it, and `service_role` cannot read `private.check_ins`. A new function that wants it calls this one, or does not get it.
- **No coordinates**, in no parameter, table or log: the phone checks the 150 m.
- **Ends without a job:** `ends_at` and the friendship are looked at in every call. The nightly job only deletes what is older than 30 days.
- **Nothing else gives it away:** no number moves when one person arrives, and nobody else's review has an hour. See the contract before adding a count or a time to an answer. Test 222 asks every function and table before and after; a new function whose arguments it does not know fails it.
- **One at a time for each person:** `check_in` locks the person's row first, so two phones, or one that asks twice, wait for each other.

## Asking for a punch card, and giving one

Migration `20270120100000_card_requests.sql`, tests 200 to 202.

| Who | Function | What it does |
|---|---|---|
| Signed-in person | `ask_for_card(p_cafe_id)` | Asks, once per person and café. A second tap gives the same answer. Verification is not needed. |
| Signed-in person | `my_card_asks()` | Every café they asked for, as `uuid[]`. `ask_for_card` answers with the same list, the new café in it: the app keeps it as a set. |
| Owner | `owner_cafe(p_cafe_id)` | Also `asked_for_card`: how many people ever asked. |
| Team | `team_card_asks(p_cafe_ids, p_offset, p_limit)` | `total`, `people` and `cafes`: `id`, `name`, `area`, `city`, `status`, `has_card`, `asked`, `waiting` and `months` (`month` as `2026-12`, `asked`), the most asked first. Without `p_cafe_ids`, every café somebody asked for. `waiting` is who would be told, and `people` counts them once each over all the cafés. |
| Team | `team_give_card(p_cafe_ids, p_brand_id, p_brand_name, p_card_slots, p_reward_text)` | Gives 1 to 100 cafés their card, all or none, with a brand there is or with a new one. Answers `brand_id`, `cafes` and `told`. |
| Team | `team_cafes(p_search, p_card, p_offset, p_limit)` | The list of cafés by name, in pages: `total` and `cafes`. |

Refusals: `P0002 not_found`, `55000 has_card` (it has a card already), `22023 cafes` and `22023 brand` (what `team_give_card` was given), `23514` (a new brand outside the limits of `brands`).

- **Telling.** The trigger `cafes_tell_card_asks` tells everybody who asked and was not told yet, whichever way `has_card` goes on: the function, the admin or SQL by hand. A café that is not live tells them on the day it goes live. `private.card_asks.told_at` is set once, so a card taken away and given again tells only whoever asked in between.
- **Names and numbers.** `private.card_asks` says who asked and goes with the account. `private.card_ask_months` has the number per month and stays. Nobody can read who asked, the team neither.
- **Old visits.** `private.cafe_visit_months` keeps a café's visits per month without names, for the team, also after it joins and after the check-ins behind them are deleted. The check-in of piece 3a calls `private.add_cafe_visit(p_cafe_id, p_at)` in its own transaction, once for each check-in at a café without a card. Nothing calls it yet. It is not `cafe_month_check_ins`, which follows `visits` down as well as up.
- **Taking a card away** is SQL only: `update public.cafes set has_card = false where id = '<id>';`.

## Explore and the café page (C2)

Migrations `20261222200000_explore.sql`, `20270119110000_explore_every_cafe.sql`, `20270121110000_cafe_visits.sql`, `20270121120000_find_cafes.sql` and `20270122100000_card_words_on_the_map.sql`. Every café has a `building` and a `paint` (types `cafe_building` and `cafe_paint`, with the app's own names); without one given it is a brick corner shop. `look_changed_at` is stamped when either changes, `live_at` when the café first goes live.

Four functions, open to signed-out people too, who get no card, no reward and no events:

| Function | Returns |
|---|---|
| `explore_cafes(p_city, p_area, p_ids)` | One row per live café. `p_city` is Lahore unless given; without `p_area`, the whole city. With `p_ids`, only those cafés, with the places they have on the whole map: that is how `search_cafes` and `cafe_page` read a few of thousands. |
| `explore_map(p_city, p_area)` | The rows of `explore_cafes` as one json list, by name and then id. **The app reads this one:** the API cuts rows off at 1,000 (`max_rows` in `config.toml`), and one value is never cut. `explore_cafes` stays for apps installed before. |
| `search_cafes(p_query, p_city)` | `query`, `city`, `groups`, `neighbourhoods`, `in_area`, `named`, `named_total`: see Search below. The cafés inside are rows of `explore_cafes`. |
| `cafe_page(p_cafe_id)` | `cafe` (its row of `explore_cafes`) and `details` (`description`, `address`, `phone`, `photos`, `reward_text`); null when the café is not live. |

They count over everyone's visits and return numbers, never who. Undone visits do not count.

- **Punch card here:** `has_card`. Without it `slots`, `punches` and `days_since_joined` are null, `reward_ready` and `is_new` are false, and `reward_text` is null. With it, `reward_text` is what a full card gives in the café's own words, on the map and in search as on the page. `brand_id` and `brand_name` are null for a café without a brand.
- **Hours:** `hours` are always there to show. `hours_confirmed` is false when the café's own are not known, which means that no day has a time; `hours` are then the general ones. Say "Not confirmed" beside them, and never "closing soon".
- **Your card:** `punches` is null while the person holds none. A full card empties into a reward, so "reward ready" is `reward_ready`, never `punches` against `slots`.
- **Visits:** `visits_30_days`, for everybody and signed out too. Null below 10: the number itself is never sent. What a visit is stands in one place, the view `private.cafe_visits` (`cafe_id`, `at`): at a café with a card, an order where the barista gave punches, one visit whatever its number of drinks, not undone and not from before `card_since`. The window is the 30 whole days up to yesterday in Lahore (`20270123130000_counts_by_day.sql`), so no number moves when one person arrives. At a café without a card it is a check-in, one for each person and day, without the brand's own staff (`20270123100000_check_ins.sql`); from the day it has its card those count no more, also after it. The team's totals by month are another count: the same check-in also calls `private.add_cafe_visit` (Asking for a punch card, and giving one). The index `visits_counted_idx` holds all the view reads.
- **Busy:** `check_ins_last_hour`, from the same visits: 10 for 10 or more, else 0. How many there are is never sent.
- **Popular:** `popular_place` is the place in the area by those visits, null below 10, and `is_popular` applies the rule: top 3, in an area with 10 or more live cafés, with a card or without.
- **New:** `is_new` for the first 30 days from `card_since`.
- **Events:** confirmed, not over, starting within 7 Lahore days counting today. `day` 0 is today, also for one that began last night and is still on.
- **Rating and rank:** `rating`, `rank_in_area` and `rank_in_city` are null and `reviews` is 0 until C3 fills them.

**General opening hours** are one row, `private.general_hours`: 12 pm to 12 am every day to begin with. The team changes them for every such café at once, for Ramadan for example, and no new app is needed. `team_general_hours()` gives `hours` and `changed_at`; `team_set_general_hours(p_hours)` takes a whole week in the shape of `cafes.hours` and refuses anything else (`22023 hours`). As `postgres` in the SQL editor:

```
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
select public.team_set_general_hours((select jsonb_object_agg(d, '[["18:00", "03:00"]]'::jsonb)
  from unnest(array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) d));
```

Events do not use them: an event is checked against the café's own hours, and unknown ones stand in nobody's way.

`private.cafe_day_visits` holds the visits the map counts, by café and day, kept by a trigger on `visits` and one on `private.check_ins`: the 30 days of `visits_30_days` are added up from it. Whoever writes visits with the triggers off fills it too, as `load/fill.sql` does.

`private.cafe_month_check_ins` still counts the visits of every calendar month, by a trigger on `visits`. The map no longer reads it, and the totals the team keeps are in `private.cafe_visit_months`.

### Groups of neighbourhoods

Migration `20270121100000_area_groups.sql`, test 205. Gulberg II and Gulberg III are in Gulberg, DHA Phase 5 is in DHA.

- **Ask `private.area_group(p_area, p_city)`.** Two neighbourhoods are near each other when it gives the same for both. Ranks and "popular" do not use it: they stay by the exact neighbourhood.
- A group is the name without its number, phase, block or sector (`private.area_group_name`), so a new neighbourhood needs no work. The table `private.area_groups` holds only what the team said instead.
- For the team: `team_area_groups(p_city)` lists every neighbourhood with `area`, `group`, `cafes` and `corrected`; `team_set_area_group(p_area, p_group, p_city)` sets one, and an empty group goes back to the name. There is no page for it yet. As `postgres` in the SQL editor:

```
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
select public.team_set_area_group('Cavalry Ground', 'Cantt');
```

**Before the launch, and whenever cafés are added or closed: look for a city that stands alone for one or two cafés.** Somebody who may not know where a hangout or an event is reads the city alone when fewer than three cafés stand behind the neighbourhood and its group (`private.hangout_shown_area`). Everybody can work out from the list of cafés which ones those are. With fewer than three of them in a city, "Lahore" says which café it is. This has to find nothing:

```
select c.city, count(*) from public.cafes c
 where c.status = 'live' and private.hangout_shown_area(c.area, c.city) is null
 group by c.city having count(*) < 3;
```

If it finds a city, these are the neighbourhoods:

```
select distinct c.area, c.city from public.cafes c
 where c.status = 'live' and private.hangout_shown_area(c.area, c.city) is null;
```

Give each of them the group of a neighbour with `team_set_area_group`, as above, so that the small neighbourhoods of that group have three cafés together or more, and ask the first question again. Neighbourhoods with three cafés or more of their own do not count for that: they say their own name.

### Search

Migration `20270121120000_find_cafes.sql`, test 207. It chooses the cafés by name first and only then reads those in full.

- **What fits:** every word typed starts a word of the name, whatever the case or accents. Gulberg III is also Gulberg 3, and Fernhouse is also Fern House. `private.search_match` gives 0 for the name itself, 1 for a name that starts with it, 2 for the rest, and lists go in that order. `private.name_matches` says only whether it fits: the admin's list of cafés (`team_cafes`) finds what the app finds. After that a place goes by its number of cafés and a café by its rank in the city, then by name.
- `groups` are `{name, cafes, areas}`, of two or more neighbourhoods. `neighbourhoods` are single ones, `{name, cafes}`, found by their own name or their group's.
- `in_area` is the best place found: `{area, areas, total, cafes}`. "Gulberg" gives the group, "Gulberg III" only that. `total` is how many cafés it has, `cafes` the first 100. **The rest are in `explore_map`, where `area` is one of `areas`:** the phone has that already, so no part can be missed or come twice.
- `named` holds up to 50 cafés outside those neighbourhoods, and `named_total` how many match.

### A missing café

Migrations `20270121130000_missing_cafes.sql` and `20270121140000_missing_cafes_my_data.sql`, test 208.

| Function | Who | Returns |
|---|---|---|
| `tell_missing_cafe(p_name, p_area)` | signed in, verified or not | nothing. `22023 name` (1 to 80 characters), `22023 area` (up to 60, may be left out), `CF073 words`, `CF122 day` after 20 in a day |
| `team_missing_cafes()` | admins | `open` (up to 200, the most asked first), `open_total`, `answered` (the last 50). Never who asked |
| `team_answer_missing_cafe(p_key, p_answer, p_cafe_id)` | admins | nothing. `added`, with a café to point to if there is one, or `not_a_cafe`; `open` takes an answer back |

A name is known by `private.cafe_key`, without spaces, signs, capitals and accents, so "Fern House" and "fernhouse " are one and each person counts once. The rows are in `private.missing_cafe_asks`, are in a person's own copy of their data (`my_data`, `missing_cafes`) and go with the account; answers are in `private.missing_cafe_answers`. After "added" a name comes back when somebody names it again, and `people` then counts those who did since. After "not a café" it does not.

## The oldest app version accepted (18.10)

When a change to the server leaves old apps unable to work with it, set the oldest version that still can. Older apps then show "Update Commotion to carry on" in place of everything. Run it as `postgres` in the SQL editor; no app role can read or change the table (`private.app_versions`, one row):

```
update private.app_versions set oldest_accepted = '1.2.0';
update private.app_versions set oldest_accepted = null;   -- every version may carry on
select public.app_start();                                -- what the apps are told
```

- The number is the `version` in `app/app.config.ts` of the oldest build that works, two or three numbers. It is empty until someone sets it.
- **Set it only when that version can be downloaded in every store the app is in.** Before that, people have nothing to update to. A version newer than any build shuts everyone out.
- An app learns it when it next starts, with the question it asks then anyway, so one that stays open carries on until it is closed. Without internet the board never shows, and the check-in code works.
- A counter phone shows it on the name list only, never while a shift is open.
- A preview update keeps the version of the build it goes to, so it does not get anyone past the board.

## Sample data (C1, D105)

`private.sample_load` fills a test database with a lived-in world: cafés and communities from two lists, and invented people with about two months of visits, punches, rewards and XP. **Test databases only, never production.** The lists hold real names, so they and the generated call stay outside this repository, which is public.

### Marking a database as a test database

Load and unload refuse to run until this has been run by hand, once, as `postgres`:

```
insert into private.test_database default values;
```

No migration and no seed runs it. To take the mark off: `delete from private.test_database;`. No app role can call the loader or read its tables; only the database owner can.

`is_test_database()` (migration `20261222240000_test_database_flag.sql`), open to signed-out people too, says whether the row is there and nothing else. Since migration `20261224150000_oldest_app_version.sql` the app asks `app_start()` instead, which gives the same answer with the oldest version accepted, and shows its "Sample data" mark by it.

### Loading and unloading

```
node supabase/sample/make-call.mjs "<folder with cafes.json and communities.json>" [seed number]
```

This writes `load-sample.sql` in that folder: one `select private.sample_load(...)` call, to run in the SQL editor. It takes a few seconds and returns counts of what it made. Loading again takes the old world away first, so the result is the same as loading once; do it whenever the events have passed. The same lists and seed number give the same world, measured back from the moment of loading. To remove it:

```
select private.sample_unload();
```

- **The lists:** cafés are `{osm_type, osm_id, name, lat, lon, area, brand, opening_hours}`, 1 to 100 of them; communities are `{name, kind, about}`, at most 30. Leave a row out of the file to leave it out of the world. Hours are read when they look like `Mo-Fr 08:00-23:00; Sa-Su 10:00-23:00`; otherwise the café gets a plain invented week.
- **People:** 150 customers and one owner per brand. Their numbers are `+92 399` and seven digits. Pakistani mobile operators use 30x to 34x, with 355 for SCO and 364 once used by Instaphone; no operator is known to have been given 39x, so no message can reach a real person. They have no phone registered, so staff can add drinks for them by number but cannot scan them.
- **Events:** each community has one or two confirmed events to come and, if it is at least four days old and the host café was open, one in the last two weeks. Most of the people going to the past one were scanned there by one of its hosts.
- **PINs:** every sample staff member gets the PIN 0000, so any sample café's counter can be tried. `select private.sample_pins();` does the same on a world that is already loaded, and replaces a PIN set in the admin site.
- **Real accounts:** the seed, the test numbers and real accounts are never changed. If a real account has used something in the sample world (a visit, a membership, an RSVP, a counter phone), unload keeps that café, community or event with what it depends on, says so under `kept`, and the next load takes it up again. While a café is kept and unloaded, its owner shows as a barista without an account.
- **Record:** `private.sample_rows` lists every brand, café, staff member, community, event, season and account the loader made. Everything else it makes belongs to a sample account and goes with it.

### Giving a test account a history (C1c)

The sample people cannot be signed in to. To see a lived-in wallet, sign in once with a test number, load the sample world, then run:

```
select private.sample_adopt('+92...', 1);   -- the number, and a seed number
select private.sample_unadopt('+92...');    -- takes that account's history away again
```

- **What it writes:** about 15 visits over the last six weeks at six sample cafés of different brands, never one where the person works. The wallet then has a reward ready, a card two punches short, a new card with one punch from today or yesterday, and three in between. The person is a member of two communities, went to a past event of one and is Going to the next event of the other. Every visit goes through `private.sample_visit`, so it earns what a scan earns.
- **Rank:** the visits are divided over this season and the last so that the person lands near the middle of the city's board. The counts give `rank`, `rank_of` and `rank_in_middle` (30% to 70%). In the first days of a month the middle may be out of reach.
- **Seed number:** it only picks which cafés, visits, communities and events. Give a second account another number.
- **The account itself** (name, phone, settings, the date it was made) is not changed, so its visits can be older than the account.
- **It goes** with `sample_unadopt`, `sample_unload` or a new `sample_load`, so adopt again after loading. What the person did themselves stays; a card that mixed real and sample drinks may start again from 0.
- **Record:** `private.sample_adoptions` lists the visits, communities and events written for each account.
- **It refuses** when the sample world is not loaded or its events are too old (load it again), when nobody has signed in with the number, and when the account already has a history.

### Looks and opening dates (C2)

`sample_load` ends by giving every sample café a look and an opening date, so a fresh load needs nothing more. A world loaded before migration `20261222260000_sample_cafe_looks.sql` needs this once; it keeps a test account's history, which loading again would remove:

```
select private.sample_dress_cafes(1);   -- the seed number
```

- **Look:** buildings and paints are given in turn, area by area, so all are used about equally often and up to six cafés of an area all differ in both. Cafés of one brand do not share a look. `look_changed_at` stays null.
- **Opening date:** `live_at`, and `card_since` with it, is 2 to 14 months before the load, and 2 to 28 days for about one in eight, which show as new. It is always before the café's first visit; no visit is moved.
- **Short name:** the list's brand, where the café's name is the brand and something more and the brand has one café in that area. Descriptions and phone numbers stay empty: nothing is made up about a real café.
- **It returns** `cafes`, `changed`, `new` and `short_names`. The same seed number a second time gives `changed` 0. It refuses when the world is not loaded, and never touches other cafés.

### Reviews, seasons and challenges

Migration `20261222270000_sample_reviews_season_challenges.sql`. `sample_load` runs all of this last. On a world that was loaded before it, run these once, in this order; they keep a test account's history, and a second call changes nothing:

```
select private.sample_pins();
select private.sample_season(1);       -- the seed number
select private.sample_challenges(1);
select private.sample_reviews(1);
```

Announcements and the events of "Most visited this month" are not part of `sample_load`. Call both after every load, or on a world that is already loaded; a second call changes nothing, and unload takes away what they made:

```sql
select private.sample_announcements(1);     -- one or two posts by the organisers of each community
select private.sample_month_events(1);     -- an event with guests last month and this month, where there is none
```

A guest counts from 6 in the morning after the event, so a month of the sample goes from the evening before its first day to the last evening but one. On the first of a month, from 6 in the morning, there is a list: call the second one again when a new month has begun.

- **Visits first:** the season and the reviews add visits, by the rules of a real one, until 112 sample people are on last month's and this month's board and every café but the quietest fifth has 6 to 9 visitors. A visit is added only at a brand the person never went to, so no card, first visit or opening date changes. In the first days of a month there are fewer.
- **Season:** closes every month that has ended, with `private.close_seasons`, as the scheduler does. A test account with a history gets its result; one that is given a history later takes its place in it, and leaves it with `sample_unadopt`. Unload opens a season again that is not the loader's own.
- **Challenges:** four for the running month, from its first day, with the progress of everyone's visits so far, a test account's included. When a new month begins, call `sample_season` and `sample_challenges` again. Real accounts without a sample history move from their next visit on.
- **Reviews:** by sample people only, within two days of a visit, with invented, general words that name no café. The quietest fifth of the cafés and a few others stay under 5 reviews and show as new. The café's owner answers some.
- **Unload** removes all of it, and flags on sample cafés that name nobody. A challenge that a real account has moved in stays, under `kept`.

### Adding a section (announcements)

1. In a new migration, write `private.sample_<name>(p_seed integer)`. Take rows from `private.sample_rows` and every choice from `private.sample_rand(p_seed, '<key>')`, never `random()`; make ids with `private.sample_uuid`.
2. Replace `private.sample_load` with a copy that also calls it, and add its counts.
3. Rows that go with a person's account need nothing for unload. For others, add the kind to the check on `private.sample_rows` and to `private.sample_unload`. If a table's rows are deleted together with a café, community or event and a real person can own one, add it to the `v_used` checks there.
4. If the visit rules in `private.record_visit_core` change, change `private.sample_visit` the same way. Test 20 compares the two and fails when they differ.
5. Revoke execute from `public, anon, authenticated`, and add the rules as queries in `tests/20_sample_data.test.sql`.

## Reviews and ranking (C3)

Migration `20261222210000_reviews_ranking.sql`. Every write goes through a function; no client writes these tables.

| Table | Who reads it directly | What it holds |
|---|---|---|
| `reviews` | your own, admins | one per person per café, resting on a visit (`visit_id`) or, at a café without a punch card, on a check-in (`checked_in`); `removed_at` when the team removed it |
| `review_replies` | admins | the café's one reply to a review |
| `review_reports` | admins | the team's queue: `answer_by` is 3 days after `created_at`; `status` is `open`, `dismissed` or `removed` |
| `hidden_people` | nobody | who hid whom, for themselves only |
| `cafe_scores` | anyone | the cache: count, score, averages, ranks |
| `review_terms_acceptances` | your own | who accepted which version of the review terms, and when |

| Function | Who | Returns |
|---|---|---|
| `cafe_reviews(cafe_id, sort, limit, offset)` | signed in | `count`, `rating`, `rank`, `parts`, `spread`, `tags`, `access`, `total`, `reviews` (own first); null if the café is not live. `sort` is `recent`, `highest`, `lowest` or `replies` |
| `review_draft(cafe_id)` | signed in | `access` and `mine`, and `terms` (a version) when the caller has to accept that first. `access.kind` is `open`, `noVisit`, `staff`, `signedOut` or `removed`; what comes with each is in `docs/contracts/check-in.md` |
| `accept_review_terms(version)` | signed in | nothing. Refused unless it is the current version |
| `post_review(cafe_id, stars, coffee, atmosphere, service, tags, text)` | signed in | `id`, `edited`, `visited_at`, `created_at`, `edited_at`. Writes or edits |
| `delete_my_review(cafe_id)` | signed in | nothing |
| `review_to_report(review_id)` | signed in | the review a report is about, or null |
| `report_review(review_id, reason, note)` | signed in | `id`, `status`, `answer_by`. The caller no longer sees the review |
| `hide_review_author(review_id)` | signed in | nothing |
| `owner_reviews(cafe_id, filter, limit, offset)` | the café's owner | `count`, `rating`, `rank`, `counts`, `reviews`. `filter` is `no_reply`, `all` or `reported` |
| `owner_review(review_id)` | the café's owner | one review with `cafe_id` and `cafe_name` |
| `owner_reply_review(review_id, text)`, `owner_delete_reply(review_id)` | the café's owner | the reply; nothing |
| `owner_report_review(review_id, reason, note)` | the café's owner | `id`, `status`, `answer_by`. The review stays up |
| `team_remove_review(review_id)`, `team_close_report(report_id)` | admins | what changed |
| `team_review_reports()` | admins | `{open, answered}`: open reports grouped by review, the one due soonest first, and the last 50 answered |
| `team_dismiss_reports(report_ids)` | admins | how many it answered, all in one transaction |
| `ranked_cafes(city, area)` | anyone | `area`, `city`, `cafes`: ranked first, then new; null when no live café is there |

| Error | Meaning |
|---|---|
| `42501` | Not signed in, not this café's owner, or not the team |
| `P0002` | No such live café, review or report |
| `22023` | A value breaks a limit |
| `CF021` | No verified visit here in the last 30 days |
| `CF022` | Works or worked at this café, or works at another of its brand |
| `CF023` | The team removed this person's review here |
| `CF024` | Reporting or hiding your own review |
| `CF025` | The current review terms are not accepted yet |

- **Score:** the rule in `CLAUDE.md`, with the city average weighted by age as the app's `lib/ranking` does. It ranks; screens show `rating`, the plain average. Both are null under 5 reviews.
- **Ties:** more reviews first, then the name.
- **Keeping it current:** a trigger recomputes the café's whole city inside every change to a review, and when a café opens, pauses or moves. Weights also fall with age, so the daily job runs `private.refresh_cafe_scores()` as well.
- **Terms (D110):** migration `20261223180000_review_terms.sql`. A first review needs an acceptance. Someone whose review was up before there were any terms is not asked. `private.review_terms` is the one place for the version: `insert into private.review_terms (version) values ('2027-03-01');` asks everyone again at their next review or edit. The rules shown in the app are in `app/src/components/cafe/ReviewTermsSheet.tsx`.
- **Burst:** 5 or more new reviews of one café within an hour write one `review_burst` row to `flags`.

## Verifying people

Migrations `20261229100000` to `20261229140000`, tests 100 to 103. What every function answers is in `docs/contracts/verification.md`.

### Set up once per hosted project

1. **Push the migrations:** `npx supabase db push`. They also make the two private buckets.
2. **Put two secrets in the vault,** once, in the SQL editor, so that the database can ask storage to delete files. They are the same two that the erase of deleted accounts uses; skip this when they are there (`select name from vault.secrets;`):
   ```sql
   select vault.create_secret('https://<project ref>.supabase.co', 'project_url');
   select vault.create_secret('<secret key, from Project settings, API keys>', 'service_role_key');
   ```
   Without them the admin page still deletes each video with the decision. What that missed, tries that were abandoned and deleted accounts wait, and the admin page lists them with the reason.
3. **Add the reviewers.** Being an admin is not enough, and a reviewer does not have to be an admin. The person signs in to the app once first. `scope` is `all`, `women` (only people who say they are a woman) or `others`:
   ```sql
   insert into private.verification_reviewers (user_id, scope)
   values ('<user id>', 'all')
   on conflict (user_id) do update set scope = excluded.scope;

   ```
   The admin's Team page shows who has the role and takes it away.

To see that it works: `select * from private.verification_deletions;` a minute after a decision. Empty is good; a row that stays has the last error with it. `select private.verification_cleanup();` runs the job by hand, and `select status_code, error_msg from net._http_response order by created desc limit 5;` shows what storage answered.

### By hand

- **The reasons for declining** are rows of `private.verification_reasons`. `active` false takes one off the list. The person reads the text.
- **Taking an approval back, or correcting "woman".** On the page Verification in the admin, under Verified people. Not by hand: a row that is deleted here leaves the person's places at events as they are.

### Verified people on a test database

These refuse unless the database is marked as a test database, and nobody is told anything:

```sql
select private.sample_verification(1);                                   -- the seed number: two in three sample people
select private.sample_set_verification('<user id>', 'approved', true);   -- one person; true: a woman
```

The states are `not_started`, `waiting`, `approved` and `declined`. A tap-through sets its own account with the function `test_set_my_verification(state, woman)`. Call `sample_verification` after every `sample_load`. These people have no picture and no video, so a waiting one shows the reviewer what a missing video looks like.

## The café owner's area (C7)

Migration `20261223110000_owner_area.sql`, for "Manage café" (14.1, 14.2, 14.8, 14.9) and the event perk of 14.3. Each function answers only a current `owner` of that café, from their own account (`42501` otherwise).

| Function | Returns |
|---|---|
| `owner_cafes()` | `id`, `name` of the live cafés they own; none means no "Manage café" |
| `owner_cafe(cafe)` | first week or the week's numbers, reviews, look, punch card, staff names |
| `my_owner_pin_is_set(cafe)` | `true` or `false`: whether the caller has a PIN of their own at this café. For the page that makes the counter code |
| `owner_look(cafe)` | the look and `next_change_at`, null when it may change now |
| `owner_save_look(cafe, building, paint)` | the same; `CF031` within 30 days of the owner's last change, `CF032` for the same look |
| `owner_event_perk(event)`, `owner_set_event_perk(event, perk)` | `none` or `double_punch`; `CF033` once the event has started or is not waiting or confirmed |

- **Numbers:** the last 7 full days in Lahore against the 7 before, without undone visits. A new card counts at the café that gave its first punch.
- **Look:** the team changes it directly on `cafes` at any time, which also ends the owner's wait.
- **Perk:** stored in `private.event_perks`, given at the counter to guests whose ticket was scanned (see The double punch). It belongs to the café that set it: an event that moves starts again with none. The week's punches include the perk's.

## Notifications and the account (C8)

Migrations `20261223190000_notifications.sql` and `20261223200000_delete_account.sql`, tests 33 and 34.

- **`notifications`** has one row for each thing told to one person, written by triggers in the same transaction as the thing itself. `source_key` names the happening, so nothing is told twice. A person reads their own of the last 30 days. What happened more than a day ago is not told, and the sample data functions tell nobody anything (`private.sample_guard`).
- **By the scheduled jobs:** a reward that ends in 7 days, a season that ends in 2 days and an event that starts in 3 hours are written there, and what is older than 30 days is deleted (see "The scheduled jobs").
- **Pushes:** see "Pushes" below. `set_push_token(device_id, token)` stores a phone's token, and null removes it. `revoke_device` and registering another phone remove it too.

| Who | Functions |
|---|---|
| Signed-in person | `mark_notification_read`, `mark_all_notifications_read`, `my_visit_baristas`, `my_settings`, `set_home_area`, `set_notice_switch`, `notice_ask_due`, `mark_notice_asked`, `set_push_token`, `my_badge_count`, `account_losses`, `my_data`, `delete_my_account` |
| Service role | `delete_old_notifications`, `claim_pushes`, `report_pushes`, `pushes_to_check`, `check_pushes` |

**Deleting an account.** `delete_my_account()` works only on a session opened with Google or Apple in the last 5 minutes (the `amr` claim of the token; `private.require_fresh_sign_in()` has the exceptions), and refuses the only owner of a café or the only organiser of a community. Everything of the person goes. Their visits, punches, rewards and attendance stay as figures of the café and the community, on a new account with no name, number or way to sign in (`raw_app_meta_data` has `stands_in`). A staff row of theirs stays as "Former staff".

**Archived accounts (D114).** Migration `20261224160000_archive_account.sql`, test 46. Before anything changes, `delete_my_account()` writes every row it is about to delete or rewrite to `private.archived_accounts`. The rows are found from the foreign keys, so a new table is covered when its key to a person cascades or is set to null; test 46 names one that is not. The app cannot read the archive. The team puts an account back in the admin, under Deleted accounts (migration `20270215100000_team_put_back.sql`, test 320). The same in the SQL editor, which also says what could not return:

```sql
select id, phone, archived_at, erase_after, restored_at, erased_at from private.archived_accounts order by archived_at desc;
select private.restore_account('<id>');
```

It tells nobody and gives back a list of what could not return, `[]` when everything did. It refuses an archive that was already put back (`CF052`), a sign-in that has a new account (`CF053`) and an archive that was erased (`CF054`). The person signs in again. Nobody outside the team is promised that an account can come back.

**Deleting for somebody.** Never delete a user in the dashboard: the café's figures would go too, and their photos would stay. Use this, which does what the app does, for example for somebody who is banned and asks:

```sql
select id, phone, email from auth.users where phone = '923001234567';
select private.archive_account('<id>');
```

**Erased after 30 days.** Migration `20261226110000_erase_accounts.sql`, tests 71 and 72, contract `docs/contracts/erase-and-ban.md`. An archive is due 30 days after it was made (`erase_after`); one from before this migration, 30 days after the migration ran. The nightly step empties the archive and removes every other thing that says who it was: photos and other files, reports about the person, what they wrote in reports, the team's note on a flag, a ban's note, and their lines in the sign-in service's log. Visits, punches, rewards and attendance stay on the empty account, which nothing connects to the person any more. XP goes with the account. Backups of the project hold erased data until they are overwritten.

Files need the storage service, so each project needs two secrets in its vault, once, in the SQL editor. Without them the database part is still erased, the files wait, and the log of the daily job says so:

```sql
select vault.create_secret('https://<project ref>.supabase.co', 'project_url');
select vault.create_secret('<secret key, from Project settings, API keys>', 'service_role_key');
select * from private.files_to_erase;  -- what is waiting; empty is good
```

**Bans.** Migration `20261226100000_bans.sql`, test 70, same contract. The team bans on the People reports page of the admin, with a reason that only the team reads. The person is signed out, cannot sign in, and every request with what is left of their token is refused by `public.check_request()`, which the API runs before each request. After a push to a hosted project, check that it does: `select rolconfig from pg_roles where rolname = 'authenticator';` shows `pgrst.db_pre_request=public.check_request`. When a banned account is erased, only a keyed hash of its sign-in stays (`private.banned_identities`). The key is the vault secret `banned_identity_key`, which the migration makes; never change or remove it. Once an account is erased its ban can be lifted only by somebody who knows the sign-in:

```sql
delete from private.banned_identities where hash = private.identity_hash('google', '<their Google id>');
```

## Pushes

Migrations `20261228100000_push_outbox.sql` and `20261228110000_push_words.sql`, the edge function `send-pushes`, tests 90 to 92 and `send-pushes/handler.test.ts`. How a job adds a kind of push: `docs/contracts/pushes.md`.

`private.tell` writes the notification and a row in `private.push_outbox`, in the transaction of the thing itself. `send-pushes` claims rows and sends them through Expo's push service. It is called in two ways: by `pg_net` for an urgent kind, which sends its request only after the commit, so the push leaves within seconds; and by the cron job `commotion-pushes` every minute, for the rest and for anything a call missed. A row belongs to the run that claimed it, so two runs never send the same one.

**Setting it up on a hosted project (for the PM).** Until this is done nothing is sent, and the list in the app fills as before.

1. Apply the migrations.
2. `npx supabase functions deploy send-pushes --no-verify-jwt`. The database has no user session: it sends the service role key, and the function works with the key it is given, so any other key can do nothing.
3. The vault needs `project_url` and `service_role_key`, the same two as for erasing files (see "Erased after 30 days" above). Where they are there already, there is nothing to do.
4. The keys, once: the Firebase service account for Android and Apple's push key, both in the Expo project (`npx eas-cli credentials`). Without them Expo answers `InvalidCredentials` in its receipts.
5. Optional: turn on "Enhanced security for push notifications" in the Expo project and `npx supabase secrets set EXPO_ACCESS_TOKEN=...`, so that a stolen token is of no use to anyone.

**A test push to one person**, whose phone has allowed notifications:

```sql
select private.tell('<user id>', 'team', 'A test push', 'Tap to open the app.', null, 'test:' || now());
```

**What happened to the last ones.** Rows stay for 3 days.

```sql
select created_at, kind, status, error, attempts from private.push_outbox order by id desc limit 50;
select id, status_code, error_msg, created from net._http_response order by id desc limit 10;
```

| `status` | Meaning |
|---|---|
| `waiting`, `sending` | On its way. |
| `sent` | Expo took it. Its receipt is read after 15 minutes. |
| `accepted` | Apple or Google took it. |
| `dropped` | It should not go any more: `error` says why (read already, taken back, switched off, replaced by a newer one, no phone, too late). |
| `failed` | It could not go: `error` has Expo's reason. `DeviceNotRegistered` also takes the token off the phone's row. |

**To stop all pushes:** `npx supabase functions delete send-pushes`. What waits is dropped once it is too late, and the list in the app goes on. Leave the vault alone: erasing files needs it.

## People: the page, photos, blocks and reports (M11b)

Migrations `20261225200000_people_tables.sql`, `20261225210000_person_page.sql`, `20261225220000_people_reports.sql` and `20261225230000_people_blocked_and_data.sql`, tests 60 to 62. Every function with its answers and refusals, and what the hangouts job replaces, is in `docs/contracts/people.md`. The first version of the app does not use any of it.

**Photos** are in the private storage bucket `person-photos`, which the migration makes with its two policies. Check after a push to a hosted project that the bucket is there and not public. A database without the storage service skips the bucket and still migrates.

**Words that are refused** in every text that strangers read (names, reviews and replies, communities, announcements, events, prompt answers, hangouts, messages) are in `private.blocked_words`. Migration `20270112100000_words_everywhere.sql`, test 160; the list of functions is in `docs/contracts/people.md`. This repo is public, so it holds only a stand-in. The team keeps its own list outside the repo and adds it in the SQL editor, on each project:

```sql
insert into private.blocked_words (word) values ('first word'), ('a few words together') on conflict do nothing;
delete from private.blocked_words where word = 'blockedwordexample';
select word from private.blocked_words order by word;
```

Whole words match, whatever the capitals and punctuation. "cat" does not refuse "category", so add each form of a word. The person is not told which word it was.

**New terms for meeting people:** `insert into private.meeting_terms (version) values ('2027-03-01');`. Everybody is asked again.

**Changing the prompts** people pick from: `private.page_prompt_choices`. Set `active` to false to take one off the list; answers already on a page stay.

## Friends and shared punches

Migrations `20261231100000_friends.sql` to `20261231140000_share_flags.sql` and `20270128100000_share_once.sql`, tests 110 to 114 and 270. Every function with its answers and refusals is in `docs/contracts/friends.md`.

- **Friends:** `private.friends` has one row for a pair. Codes (`private.friend_codes`) work for 5 minutes. A person has 10 wrong tries in 15 minutes and 20 new friends in 24 hours (`private.friend_tries`).
- **The ledger:** a share is `share_out` on the payer's card and `share_in` on the friend's, both with its `share_id`. When the running card has too few punches, the newest full card opens again: a `card_open` row reverses its `card_full` row and its reward is voided. `cards.punches` stays the sum of the ledger.
- **Once for each order:** `private.plan_share` refuses an order that has a row in `private.punch_shares`. It asks under the lock of the visit's shares, so two at the same moment are one. An order from before that rule can have rows of several shares.
- **Which punch is where:** `private.punch_sources` puts punches into cards in the order they came. Punches in a card whose reward was collected cannot be shared, and an undo does not take them back.
- **Locks:** a share and an undo take the lock of the visit's shares first (`private.lock_shares`), then the locks of everybody in it, always in the same order (`private.lock_punches`). Anything new that moves the punches of more than one person must do the same. Test 114 runs pairs of them at once in two sessions.
- **Who shared what:** `select * from private.punch_shares where from_user = '<id>' or to_user = '<id>' order by created_at;` in the SQL editor.

## Chat

Migrations `20270101100000_chat_tables.sql` to `20270101150000_chat_keeping.sql`, the edge function `chat-photo`, tests 120 to 124. The contract, with the reasons and the numbers for the free plan, is `docs/contracts/chat.md`.

**Setting it up on a hosted project**

1. Push the migrations. The bucket `chat-photos` and the policy on `realtime.messages` come with them. Check that both are there: `select policyname from pg_policies where tablename = 'messages' and schemaname = 'realtime';` gives `chat: only your own line`. Without it nobody hears anything, and the chat still works from one opening to the next.
2. `npx supabase functions deploy chat-photo --no-verify-jwt`. It needs no secret: Supabase gives it the address and the keys. The database checks the person's token.
3. In the dashboard, Realtime, Settings: switch off "Allow public access". The chat uses private channels only, and nothing else uses Realtime.

**The live line.** Each person has one private topic, `chat:<their id>`. `private.chat_line` is the only place that sends, and it never sends words. A new thing to say to a phone goes through `private.chat_ping`, which leaves out banned people and an account that is being put back.

**What the team can see.** Only what `team_open_chat_report` gives: the copy that a report made. Each opening is a row in `private.chat_report_openings`. Do not add a function, a view or a page that opens a chat; test 123 fails when a function reads one without asking who is in it. The SQL editor can read every table, as it can everywhere: only the owner has it, and it is not for reading chats.

**Words that are refused** are the ones in `private.blocked_words`, above.

**How long things are kept** is in `private.clean_chats`, four lines at its top. The limits on sending are in `public.send_chat_message`, `react_to_chat_message` and `start_chat_photo`.

## Hangouts

Migrations `20270102100000_hangout_tables.sql` to `20270102130000_hangout_safety.sql`, and `20270125100000_hangouts_now.sql` to `20270125130000_hangout_notices.sql` for one that starts now, `20270128140000_hangout_notice_words.sql` for the words of two notices, tests 125 to 129 and 240 to 244. The contract is `docs/contracts/hangouts.md`. Nothing to set up on a hosted project beyond the migrations.

**Where a hangout is** is in `private.hangout_places` and nowhere else, and `private.hangout_place(hangout, person)` is the only function that gives it to somebody. A new function, notice, export or page asks that one, and never the table. Tests 125, 126 and 243 look for the place in everything a person who is not going can call.

**One that is on now** has `ends_at`; a planned one has none. Every question about it goes by that time and by nothing a job writes: `private.hangout_is_now`. `private.hangouts.start_key` is the number the phone made for the call, and not the id.

**Locks,** in this order, so that nobody waits in a circle: the people by their id (`private.lock_person` for the one who acts, `private.lock_hangout` for the others), then the check-in and the hangout, then who is in it, the chat and the notices. `private.lock_person` is `for no key update`: with `for update` two friends who start one at the same moment would wait to tell each other. Test 244 runs it from three connections.

**When the team needs the place**, for example because somebody is in danger, it is in the SQL editor and not in the admin: `select h.title, h.starts_at, p.name, p.lat, p.lon, c.name as cafe from private.hangouts h join private.hangout_places p on p.hangout_id = h.id left join public.cafes c on c.id = p.cafe_id where h.id = '<id>'`. The id is in the report: `select thing, snapshot from private.people_reports where kind = 'hangout'`. It is deleted 30 days after the start.

## Communities: follows, photos and marks

Migrations `20270115100000_community_follows.sql` to `20270115120000_community_page.sql`, the edge function `community-photo`, tests 173 to 176. The contract is `docs/contracts/communities.md`.

**Setting it up on a hosted project, before an app version that uses it**

1. Push the migrations. The private bucket `community-pictures`, its one policy and the nightly job `commotion-community-pictures` come with them. Check that the bucket is there and not public.
2. `npx supabase functions deploy community-photo --no-verify-jwt`. It needs no secret: the database checks the person's token. It uses `chat-photo/jpeg.ts` to take the hidden details out of a picture.

## Paid events

Migrations `20270105100000_held_places.sql` to `20270105190000_payments_forgotten.sql`, the edge function `payment-proof`, tests 141 to 146. The contract is `docs/contracts/paid-events.md`. Commotion never holds money: the tables keep what the host and the person said.

**Setting it up on a hosted project**

1. Push the migrations. The private bucket `payment-proofs`, its one policy and two scheduled jobs come with them: `paid-events` every minute and `paid-events-forget` every night.
2. `npx supabase functions deploy payment-proof --no-verify-jwt`. It needs no secret. It uses `chat-photo/jpeg.ts` to take the hidden details out of a picture.
3. Nobody can set a price until the team allows it, one organiser at a time, on the admin page Paid events.

**Who reads what.** The host's account: only a verified person with a place at that event. A proof: its owner, the event's organisers, and the team while there is a report on that payment. The host café's staff read neither.

## Load test

A database of its own on GitHub's machine, filled with an invented first year, and the busiest moments played on it through the API. It never touches a hosted project.

What it said about a busy Friday evening, and which plan that needs, is in `docs/LOAD.md`.

- **Run it:** Actions, Load test, Run workflow. About 15 minutes for one scene, 45 for all. `scenes` takes any of `rush tonight races open chat friday jobs`; `small` gives the database 2 processors and 1 GB.
- **Friday evening** (`friday`) is 300 phones with the app open, 40 group chats and 20 counters for five minutes. `friday2` and `friday4` are two and four times as many of everything. A run plays one of the three: `load/friday.sql` puts everybody in place once.
- **Read it:** the summary of the run has a table for each scene: the time of the middle call, of the slowest 5 in 100 and of the slowest, and the errors. The run fails when an answer was wrong, or when a total the server keeps no longer agrees with its ledger (`load/agree.sql`).
- **Find the cause:** the artifact `load` has `<scene>-statements.txt`, where the database spent its time, and `plans.txt`, how it found the rows of each screen.
- **Change it:** the size of the database is at the top of `load/fill.sql`. `load/calls.js` has the requests of each screen, so a screen that asks something new changes there too.
- **Tonight's events** (`tonight`) are the door of two events with 40 places, about five minutes: two hosts each scan on their own phones, the guests hold up their tickets, five give up their place and five move up, two are marked by hand, and at one of the two cafés the first 3 drinks get 2 punches. The scene fails when somebody is not let in, never reads "You're in", or gets another number of punches. `races` puts one ticket in front of two hosts at once.
- **The times** are for comparing two runs. The database, the API and the callers share 4 processors, and nothing travels over a phone network.
- **A function that is asked for every row on a screen is written in plpgsql, not sql.** Postgres plans a sql function again each time the statement around it starts, which made the events of the Communities tab about five times slower. Tests 185 and 360 list them.
