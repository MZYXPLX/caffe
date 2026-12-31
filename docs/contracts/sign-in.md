# Contract: signing in with Google and Apple

The server half of replacing phone codes, by the owner's direction of 23 Dec 2026. Migrations `20261227100000` to `20261227150000`, tests 80 to 85, edge functions `delete-account` (new), `send-sms` and `staff-add-customer`. The app helper builds on "For the app", the admin helper on "For the admin", whoever changes `web/delete-account` on "For the deletion page".

What the owner enters in Google, Apple and the Supabase dashboard is in `supabase/README.md`, "Signing in with Google and Apple".

## Refusals

A refusal is an error. Decide by the code and by `details`, which holds the word, never by the message.

| Code | `details` | Meaning |
|---|---|---|
| `CF050` | `sign_in` | Deleting needs a Google or Apple sign-in from the last 5 minutes. Sign in again, then call again. |
| `CF050` | `new_sign_in` | They signed in with one that was added to the account less than 24 hours ago. Use the older one. |
| `CF050` | `code` | The same as `sign_in`, for an old account with a phone number while phone codes are on. |
| `CF051` | `only_owner`, `only_organiser` | As before: somebody else has to run the café or community first. |
| `CF104` | `phone_off` | Phone numbers and codes are switched off on this server. |
| `CF101` | `test_login` | The hidden test login may not have this role. |
| `CF102` | `wrong`, `used`, `withdrawn`, `expired` | The link or code does not work, and why. |
| `CF103` | `already`, `full`, `name_taken`, `staff_gone` | The link is good, but the role cannot be given: they have it already, the community has three organisers and co-hosts, somebody at the café has the name, or the staff entry it was for is gone or taken. The link stays open. |
| `22023` | `version`, `adult`, `name`, `role`, `place` | A value the app or admin should not have sent. |
| `42501` | | Not signed in, or not allowed. |
| `P0002` | `not_found` | No such café, community, staff entry or link. |
| `55000` | `closed` | The link was used, withdrawn or has run out in the meantime. Load again. |
| `55000` | `last_on_team` | Nobody would be left on the team. |

A sign-up that the server refuses comes back from Supabase Auth, not from a function, so it has no such code. Look at `error.message` (native) or `error_description` in the address (web), which is exactly one of:

| Message | Meaning |
|---|---|
| `sign_up_banned` | This Google or Apple account was banned. "Add another sign-in" can get it too: from the phone's own sheet it is the error's `message`; from the browser Supabase says only `Error creating identity`. |
| `sign_up_phone_off` | Phone codes are switched off. |
| `sign_up_closed` | Any other way of making an account, such as an email address. |

## For the app

### `sign_in_options()`

Before signing in, no session needed: `{"terms": "2026-12-23", "phone": false, "email": false}`.

- `terms`: the version of the terms behind the line under the buttons.
- `phone`: show the old phone sign-in and "add a customer by number" at the counter. Off in production.
- `email`: this server takes the hidden test login.
- Google and Apple are always there. When the call fails, show those two only, and call again before `finish_sign_up`.

### Signing in

| | iPhone | Android |
|---|---|---|
| Google | Native sheet, then `signInWithIdToken({ provider: 'google', token })` | The same |
| Apple | Native sheet, then `signInWithIdToken({ provider: 'apple', token: identityToken, nonce })` | In the browser: `signInWithOAuth({ provider: 'apple' })`, back through the app's own scheme, then `exchangeCodeForSession` |

- **Nonce:** make a random one, give Apple its SHA-256 (hex, small letters) and Supabase the raw one. Google's free library sends none, so "Skip nonce check" is on for Google.
- Ask Apple for the name and the email. The address may be hidden (`...@privaterelay.appleid.com`): treat it like any other and never show it to anybody else, nor as a name.
- The address stays with Supabase Auth. No table or function of ours has it. The person sees their own through `supabase.auth.getUserIdentities()`.
- Straight after signing in, call `finish_sign_up`. The line under the buttons is the consent, so there is no screen in between.

### `finish_sign_up(p_version text, p_adult boolean, p_name text default null)`

Records that the person accepted the terms and is 18 or over, with the version and the time. Returns `my_sign_up()`.

- `p_name`: what Apple's own sheet gave. **Apple gives it only at the very first sign-in**, so keep it in secure storage until this call has worked. For Google, and for Apple in the browser, leave it out: the server takes the name they sent.
- It fills an empty name and never changes one. Later changes go as now, by updating `users.display_name`.
- 1 to 60 characters; longer is cut, empty counts as none. `22023 version` when the version is not the current one (load `sign_in_options` again), `22023 adult` unless `p_adult` is true.
- A name that would be refused is left empty instead, so nobody is kept from signing in: the next of the three (`p_name`, `full_name`, `name`) that is fine is taken, and when there is none `name` is null and the app asks for one. Saving such a name in `users.display_name` answers `CF073` `words` or `CF074` `contact` (`people.md`, "Names").
- Calling it twice changes nothing.

### `my_sign_up()`

After signing in, and at every start of the app: `{"terms": null, "name": "Example Person", "finished": true, "test_login": false}`.

- `terms`: the version to accept, null when there is nothing to accept. When a new version comes, everybody gets it here: show the terms with one button, then call `finish_sign_up`. Accounts made with a phone number get it once too.
- `name` null: show the name screen, because neither Apple nor Google gave one that could be used.
- `finished` false: they never accepted any version.

A person without a phone number can do everything. `users.phone` is null for them: never show an empty number.

### `leave_sign_up()`

Deletes the caller's account when it was made less than a day ago with Google or Apple and never finished. It stays when it has a role of any kind (staff, organiser, team, verification reviewer), a visit, or punches from a friend. Returns true when it did, false when there was nothing to undo. For somebody who backs out, and for the deletion page, where signing in makes an empty account when there was none.

### Add another sign-in (Profile)

Supabase does this, no function of ours.

1. `supabase.auth.getUserIdentities()` gives what they have (`provider`, `created_at`, their own address in `identity_data.email`). Offer the one of Google and Apple that is missing.
2. Native: `supabase.auth.linkIdentity({ provider, token, nonce })`, with the token exactly as for signing in. It returns a new session for the same person: keep it. Apple on Android: `supabase.auth.linkIdentity({ provider: 'apple', options: { redirectTo } })`, then `exchangeCodeForSession`.
3. When it fails with the code `identity_already_exists`, that Google or Apple account has a Commotion account of its own. Nothing changed. Say so. Accounts are never merged: they can delete the other one first, and use its sign-in after that.

- Two sign-ins with the same visible, confirmed address belong to one account from the start: Supabase joins them by itself at sign-in. With a hidden Apple address it cannot, which is what this screen is for.
- Do not offer to remove a sign-in.
- Somebody with an old phone account on the test database keeps it this way: sign in with the code, add Google.

### One-time links

A link is `https://thecommotion.app/l/<code>`. The code is 12 letters and digits, shown as `K7P4-8QMX-2RTN`. Send it as typed, as it stands in the link, or the whole link: spaces, dashes and small letters do not matter. There is no 0, 1, I, L or O in one.

| Function | |
|---|---|
| `role_link(p_code text)` | What the link offers. Changes nothing. |
| `use_role_link(p_code text)` | Gives the signed-in person the role and closes the link. |

Both need a signed-in person and return:

```json
{
  "role": "organiser",
  "name": "Example Person",
  "place": { "kind": "community", "id": "uuid", "name": "Example Readers" },
  "expires_at": "2026-12-30T10:00:00Z"
}
```

- `role`: `owner`, `barista` (kind `cafe`), `organiser`, `co-host` (kind `community`) or `team` (kind `team`, `id` null, name "Commotion").
- `name`: how the team wrote their name: in the café's staff list, or on the community's page. For `team` it is a note only.
- Show it first with one button to accept. Signed out: keep the code, sign in, finish signing up, then show it.
- Afterwards load the owner, organiser or profile data again.
- Somewhere in Profile there is a field to type a code, for a link that did not open the app.

### The counter phone

Nobody signs in on it any more.

| Function | Who | |
|---|---|---|
| `make_counter_code(p_cafe_id uuid)` | The café's owner, on their own phone, in Manage café | `{"code": "K7P4-8QMX", "expires_at": "..."}`. 10 minutes. A new code replaces the last one, so call it when they tap, not when the screen opens. `42501` for anybody else. |
| `my_owner_pin_is_set(p_cafe_id uuid)` | The café's owner, on their own phone, in Manage café | `true` or `false`: whether the caller has a PIN of their own at this café. Another owner's does not count, nor their own at another café. `42501` for anybody else. On `false` the page says not to use the code on this phone, because their PIN is what turns counter mode off there. |
| `use_counter_code(p_code text)` | The counter phone, signed out | A status, see below. |
| `counter_turn_off(p_counter_secret text, p_staff_id uuid, p_pin text)` | The counter phone, signed out | One row: `status`, `locked_until`, `attempts_left`. See "Turning it off" below. |

| `status` | |
|---|---|
| `ok` | `counter_device_id`, `counter_secret` and `cafe_name` beside it. Keep the secret as now. It is never given again. The code is spent. |
| `wrong_code` | No such code, or one that was replaced. |
| `too_many_tries` | The fifth wrong try. The code is dead: the owner makes a new one. |
| `expired` | The right code, too late. |

- Everything after that is as it was: `counter_staff`, `counter_unlock` and the rest.
- The owner's phone sees that it worked by a new row in `counter_devices` for the café (they can read it), newest `created_at` first.
- `owner_cafes()` lists live cafés only. For a café that is not live yet, take the cafés from the owner's own rows in `cafe_staff`, as counter set-up does today.
- `register_counter_device` still works for builds that are out now. New builds do not call it.
- The app asks whoever is signed in before it sends the code. Going back sends nothing, so the code still works on another phone.

#### Turning it off

An owner turns it off from their own phone with `revoke_counter_device`, as before, or with their PIN on the counter phone itself.

| `status` of `counter_turn_off` | |
|---|---|
| `ok` | The phone is no longer a counter: its secret is gone and every shift on it has ended. Clear the phone only on this answer. |
| `wrong_pin` | `attempts_left` before a 5-minute lock. |
| `locked` | Until `locked_until`. |
| `no_pin` | No PIN is set for this owner. |
| `not_owner` | A barista. Their PIN is not tried. |

- The PIN goes through `counter_unlock`, so wrong ones count together with those at the start of a shift, for the person and for the phone.
- `CF001`: not a counter, or turned off already. `CF002`: not on this café's current staff.
- No answer: the phone stays as it is and asks again. If the first try had worked, the next one answers `CF001`.

### Delete account

1. `account_losses()` as before.
2. A fresh sign-in, always, however recent the last one was: the same buttons and calls as signing in. **When the account has an Apple sign-in, ask for Apple**, so that the link with Apple can be ended too. Check that the session is still the same person (`user.id`): with another account, sign out and say so.
3. `supabase.functions.invoke('delete-account', { body })`, within 5 minutes:

| Signed in with | `body` |
|---|---|
| Apple, native | `{ "apple": { "code": "<authorizationCode>", "client": "app" } }` |
| Apple, in the browser | `{ "apple": { "refresh_token": "<session.provider_refresh_token>", "client": "web" } }` |
| Google | `{}` |

Answers `{"status": "deleted", "apple": "none"}`. A refusal is status 400 (401 when signed out) with `{"error": {"code": "CF050", "details": "sign_in", "message": "..."}}`, the codes above.

- `apple`: `none` (no Apple sign-in), `revoked`, or `not_revoked`: the account is gone, but Apple still lists the app. Then say where to end it: Settings, their name, Sign in with Apple.
- With `functions.invoke` a refusal is an `error` whose `context` is the response: read the body with `await error.context.json()`.
- The function calls `delete_my_account()` as the person. That function still works by itself, and makes the same checks. Use it when the edge function cannot be reached.
- Apple's keys are not there yet. Until they are, every Apple account answers `not_revoked`.

Why this counts as proof: Supabase writes in the token how and when a session began. A native or browser sign-in with Google or Apple is `oauth` with its time, and refreshing the token does not move that time. Adding a sign-in also looks like `oauth`, so somebody holding a stolen session could add their own and delete with it: hence `new_sign_in`.

### The hidden test login

For the people who review the app at Apple and Google, and for our own tests. An address and a password, no Google or Apple account.

**A production build never signs it in to production.** Production has no such account, takes no email sign-ins, and a role link refuses one. The build holds the address of a second Supabase project, the review database, with invented cafés and people only (`supabase/review/load.sql`). Its `test_logins` is `customer`; the two roles a test login has there, organiser of an invented community and owner of the invented café Ferrow, are written by that file before it closes the setting. Never on the team.

1. Seven taps on the name "Commotion" on the sign-in screen open a plain form, "Sign in with email". It is not mentioned anywhere else.
2. In a production build the form always goes to the review database: `EXPO_PUBLIC_REVIEW_SUPABASE_URL` and `EXPO_PUBLIC_REVIEW_SUPABASE_ANON_KEY`. Sign in there with a separate client (`signInWithPassword`).
3. When that works: keep "review" in secure storage, sign out of production if signed in, clear the saved reads, the check-in secret, the counter secret and kept drafts, and start the app's JavaScript again. The one Supabase client is then made for the review database.
4. While on it, the app takes one fixed place in Lahore in place of the phone's, once location is allowed (`REVIEW_PLACE` in `app/src/data/location.ts`): the reviewers are abroad, and checking in works within 150 m of a café. No push address is sent and no crash report names a person. The "Sample data" mark shows, because the review database says it is a test database (`app_start`).
5. Signing out removes "review", clears the same things and starts again on production. So does deleting the account. When the phone becomes the counter of the invented café, the person is signed out but the app stays on the review database; turning counter mode off is then what goes back to production. A wrong password changes nothing.
6. When the two values are missing the seven taps do nothing.

In preview and development builds the same form signs in to the build's own database, when `sign_in_options().email` is true. That is how our tests sign in: with test accounts that may be owners, baristas and organisers there, never the team. The passwords are with the owner, never in the repo. The tap-through on the emulator is not touched by this: it runs on simulated services.

`my_sign_up().test_login` is true for such an account.

## For the admin

### Signing in

`signInWithOAuth({ provider: 'google', options: { redirectTo: '<admin address>/auth/callback' } })` (and `apple`), then `exchangeCodeForSession` in a route at that address. Nothing else changes: `is_admin()` decides, and somebody not on the team lands on "not on the team". Put a field for a code there, which calls `role_link` and `use_role_link`: that is how a new team member gets in.

Keep the phone form only while `sign_in_options().phone` is true.

### Links

`42501` for anybody but the team.

| Function | |
|---|---|
| `team_make_role_link(p_role text, p_name text, p_cafe_id uuid default null, p_community_id uuid default null, p_staff_id uuid default null)` | `{"id", "role", "name", "code", "url", "expires_at"}`. **The code is given this once.** Show it with a copy button and say that it works for 7 days, for one person. |
| `team_role_links(p_cafe_id uuid default null, p_community_id uuid default null)` | The last 50 for a café or a community; with neither, those for the team. |
| `team_withdraw_role_link(p_link_id uuid)` | Nothing back. `55000 closed` when it is no longer open. |

- `owner` and `barista` need `p_cafe_id`, `organiser` and `co-host` need `p_community_id`, `team` needs neither. `22023 place` otherwise.
- `p_name`: 1 to 40 characters. The name in the counter's list, or on the community's page. For `team`, who it is for.
- `p_staff_id`: for somebody already in the café's staff list without an account, such as a barista with only a PIN. The link then joins their account to that entry, keeps its PIN and gives it the role and name. Without it, a new entry is made when the link is used. Offer this on the staff member's page, as "Link their account".
- Refused at once, before a link is made: `CF103 name_taken`, `CF103 full`, `CF103 staff_gone`.
- An owner has no entry before they use the link, so their PIN is set after that.
- A list row: `{"id", "role", "name", "state", "made_by", "made_at", "expires_at", "used_by", "used_at", "withdrawn_at"}`. `state` is `open`, `used`, `withdrawn` or `expired`. `made_by` and `used_by` are names, null when that person has none or left.

The phone field in `cafes/[id]/staff` and `team_add_organiser` go: with phone numbers off, `team_add_organiser` answers `CF104`, and nobody has a number to look up. Adding a barista without an account stays an insert into `cafe_staff`, as now.

A person has no number to tell them apart by. In lists show the name, and for staff and organisers the café or community.

### The team

`42501` for anybody but the team. Migration `20270104100000`, test 140.

| Function | |
|---|---|
| `team_remove_member(p_person_id uuid)` | Takes somebody off the team, also the caller. `P0002 not_found`, `55000 last_on_team`. The links they made that nobody used stop working. |
| `team_remove_reviewer(p_person_id uuid)` | Takes somebody off the verifications. `P0002 not_found`. |
| `team_roles()` | `{"reviewers": [{"person_id", "name", "scope", "since"}], "removed": [{"role", "name", "by", "at"}]}`: who checks verifications, and the last 50 who were taken off, the newest first. `role` is `team` or `reviewer`. |

The members themselves are the rows of `public.admins`, which the team can read and nobody can write through the API: joining is by a link, leaving by the function above.

## For the deletion page

`web/delete-account` keeps its steps and changes its first two.

1. Two buttons. Each goes to `<project>/auth/v1/authorize?provider=google` (or `apple`) with `redirect_to` the page itself. The page comes back with the session after the `#`: `access_token`, and for Apple `provider_refresh_token`. Read it, then clear the address (`history.replaceState`). On `error_description` instead, see the messages above.
2. `my_sign_up()`. When `finished` is false call `leave_sign_up()`. When that gives true there was no account: say that there is no Commotion account with this sign-in. Otherwise carry on.
3. `account_losses()`, the tick, then `delete-account` with the body from the table above, `client: "web"`. The answer is read as in the app.

- The page's address must be in Supabase's redirect list and in the function's `WEB_ORIGINS`.
- The Content-Security-Policy needs the project's address for `connect-src`, as now. The sign-in is a page change, not a frame.
- The words "number" and "code" go; "erased for good after 30 days" is the archive job's text.

## Bans and the archive

Their contract is `docs/contracts/erase-and-ban.md`. How the two meet:

- `CF100 banned` can come from any call: sign the person out. It is theirs, and nothing here uses `CF100`.
- `delete_my_account()` is `private.require_fresh_sign_in()` and then their `private.archive_account(...)`, nothing else. Whoever replaces it keeps both lines.
- `private.before_user_created` asks their `private.is_banned_identity(...)` before an account is made, and a trigger on `auth.identities` asks it before a sign-in is added to one.

## For any job

| | |
|---|---|
| `private.accepted_app_terms(p_user uuid) returns boolean` | They accepted the current terms and are 18 or over. |
| `private.phone_codes_on() returns boolean` | |
| `private.require_phone_codes()` | Raises `CF104 phone_off`. |
| `private.is_test_login(p_user uuid) returns boolean` | An account with an address and a password. |

`private.sign_in_settings` has one row, changed in the SQL editor only:

| Column | Production | Test database | Review database |
|---|---|---|---|
| `phone_codes` | false | true until the tests no longer need it, then false | false |
| `test_logins` | `none` | `staff` | `customer` |

- **Phone codes off:** no account can be made with a number, `staff-add-customer` answers `{"status": "phone_off"}`, `send-sms` sends nothing, `team_add_organiser` gives `CF104`, and a code no longer confirms a deletion. Switch the Phone provider off in the dashboard as well: only that stops an old account from signing in with a test number.
- **`test_logins`:** what an account with an address and a password may be. `none`: there should not be any, and one that is there has no role and cannot delete itself with its password. `customer`: no role. `staff`: owner, barista, organiser and co-host. Never the team, whatever it says.

**The address and the password.** An account with a Google or Apple sign-in keeps an address that one of them gave and never gets a password: a trigger on `auth.users` refuses anything else, whatever the hosted settings say. An account with only an address and a password, the test login, is left alone. It never becomes a verification reviewer either.

## Known limits

- 18 or over is the person's word. The server cannot check it.
- The terms have a version and no text yet: the owner's text belongs on the domain, and the app opens it.
- A link gives the role to whoever uses it first. The team sees the name afterwards and can take the role away.
- `my_data()` has `sign_ins` (`kind` and `since`, never an address), `terms` and `review_terms`.
- The last member of the team can still delete their own account. The next member then comes from the SQL editor, like the first.
