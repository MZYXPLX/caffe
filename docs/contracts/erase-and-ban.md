# Contract: erasing deleted accounts, and bans

By D121 (23 Dec 2026): a deleted account is erased for good after 30 days, and of a banned person only a scrambled sign-in id is kept. Migrations `20261226100000_bans.sql` and `20261226110000_erase_accounts.sql`, tests 70 to 72. The sign-in job builds on "For the sign-in job", every job that stores files on "For a job that stores files".

## Refusals

Decide by the code and by `details`, never by the message.

| Code | `details` | Meaning |
|---|---|---|
| `CF100` | `banned` | The caller's account is banned. Every request to the API gets it, reads too, until their token ends (an hour at most). Sign them out. |
| `CF051` | `only_owner`, `only_organiser` | `archive_account`: somebody else has to run the café or community first. As before. |
| `CF052` | `restored` | `restore_account`: this account was put back before. |
| `CF053` | `phone_in_use`, `sign_in_in_use` | `restore_account`: the number, or the Google or Apple account, has a new account now. |
| `CF054` | `erased` | `restore_account`: this account was erased for good and cannot be put back. |
| `55000` | `already_banned`, `not_banned`, `on_team` | The team's ban functions. |
| `P0002` | `not_found` | No such person, and no deleted account of theirs that is not erased yet. |

## For the sign-in job

### `private.is_banned_identity(p_provider text, p_provider_id text)` returns boolean

Whether this sign-in belongs to somebody who was banned, also after their account was erased. Call it before an account is made and before a sign-in is added to an account, and refuse when it is true.

- `p_provider` is `auth.identities.provider`: `google`, `apple`, or `phone` for old accounts.
- `p_provider_id` is `auth.identities.provider_id` for Google and Apple (their `sub`). For `phone` it is the number, with or without the plus, not `provider_id`, which Supabase fills with the account's own id.
- No app role can call it. Call it from a `security definer` function owned by `postgres`. If a Supabase auth hook calls it, grant that hook's own function to `supabase_auth_admin`, not this one.
- An email address is not looked at: Apple hides it and a person can change it.

A banned person who still has an account is refused by Supabase itself (`banned_until`): signing in and refreshing a token both give `user_banned`. Only a new account needs this function.

### `private.archive_account(p_user_id uuid)` returns void

Everything `delete_my_account()` does after the code check: the archive, the café's figures onto an empty account, and the sign-in. It checks nothing about who asks. Somebody with punches from friends and no visit of their own leaves those punches and rewards on an empty account in the same way.

`delete_my_account()` is not changed here. When the sign-in job replaces it, the new body should be its own proof that the person is there, then `perform private.archive_account(private.require_signed_in());`. Two copies of the rest would drift apart. Two things to add there:

- Apple asks for the person's token to be revoked when an account is deleted. The database cannot do that.
- Words that say "with the same number" (`profile/delete/done.tsx`, `web/delete-account/index.html`) are already neutral.

The team also uses it by hand, for a person who cannot sign in, such as somebody banned: `select private.archive_account('<user id>');`.

### What else to keep

- `public.check_request()` is PostgREST's pre-request function (`pgrst.db_pre_request` on the role `authenticator`): it runs before every request and refuses a banned caller. There can be only one. A job that needs one too adds to this function.
- A second sign-in on an account ("Add another sign-in") is covered: a ban and an erase read every row of `auth.identities` of the account.

## For a job that stores files

Put a file about a person in a folder named by their account id: `<user id>/<file id>.jpg`, in any bucket, with only letters, digits, `.`, `_` and `-` in the names. When the account is erased, every file in that folder is deleted, in every bucket. A file anywhere else is not found.

Three more rules that keep a deletion whole:

- A key to a person is one column, `on delete cascade` or `on delete set null` (test 46 names a table that breaks this).
- Text about a person in a row that outlives them (a name in a snapshot, a note) has to be cleared in `private.erase_archive`.
- The word a person reads, or a name, never goes into `private.daily_job_log`.

## Out of sight at once

A row with a key to the person that says `on delete set null` stays when they delete their account, and other people may read it. Three rules, since `20270111100000` to `20270111120000` (tests 150 and 151):

- **Hide it where it is read,** when the key is null. Do not change or delete it: `private.restore_account` puts the key back, and with it everything has to be as it was. Text they wrote counts, not only their name: a title, a message, an account number.
- **A notice to somebody else** has its words written in it. When it names the person or quotes them, add its key to `private.hide_notices`. The old words wait in `private.hidden_notices` until the account is put back or erased.
- **What the team reads** in a report stays whole.

What an owner wrote for their café and an organiser for their community stays: it is the café's or the community's.

## For the team (admin page and SQL editor)

| Function | Gives |
|---|---|
| `team_ban_person(p_person_id uuid, p_reason text, p_report_ids uuid[] default '{}')` | nothing. The reason, 1 to 300 characters, is a note for the team; the person does not read it. Answers the reports given with `banned`. |
| `team_lift_ban(p_person_id uuid)` | nothing |
| `team_deleted_accounts(p_search text default '')` | `[{id, name, since, deleted_at, erase_after, banned}]`, the newest 50 whose name has the words: accounts deleted in the last 30 days and not back. `id` is the archive's, not the person's. |
| `team_put_back_account(p_archive_id uuid)` | `{left}`: how many things could not come back. `private.restore_account` does it and refuses (`CF052` to `CF054`, `P0002`). Nobody is told. In the admin: Deleted accounts. |
| `team_bans()` | `[{person_id, name, reason, since, by, deleted}]`, newest first. `deleted`: they deleted their account, and it is not erased yet. |

A ban signs the person out everywhere, stops their check-in code, gives up their places at events to come and refuses their sign-in. It does not take down their reviews or their page: the team has its own tools for those. It also reaches somebody who deleted their account in the last 30 days, and an account they made since with the same sign-in. Put back while the ban stands, such an account gets no place at an event to come; those are counted in `left`.
