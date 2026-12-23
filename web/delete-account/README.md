# The account deletion page

The web page Google Play asks for: a person deletes their Commotion account without the app (D114).
Static files, no build step, nothing loaded from anywhere else.

## Configure

1. Copy `config.example.js` to `config.js` and fill in the Supabase project URL and the publishable
   key (Supabase dashboard, Project settings, API keys). Never a secret or service role key.
   `config.js` is git-ignored.
2. In `index.html`, replace `https://YOUR-PROJECT.supabase.co` in the Content-Security-Policy meta tag
   with the same URL. Without this the browser blocks every request.
3. In Supabase, Authentication, URL configuration, add the page's own address to the redirect URLs, as
   it stands in the browser. Without this Google and Apple send people to the site's home page.
4. Give the edge function `delete-account` the page's origin in `WEB_ORIGINS` (`supabase/README.md`).
   Without this the account still goes, but its link with Apple stays.
5. Fill in the gaps marked in square brackets in `index.html`: the developer name, why the copy is
   kept for 30 days, and the days for safety copies. The text follows `docs/ACCOUNT-DELETION-PAGE.md`.

## Host

Upload this folder (all files, with `fonts/`, without `logic.test.js`) to any static host, over
HTTPS. Give its address in the Play listing (Data safety, "Delete account URL").
Where the host allows headers, add `Content-Security-Policy: frame-ancestors 'none'` so that no other
page can frame it: a meta tag cannot say this.

The database needs the migrations up to `20261226110000_erase_accounts.sql`, and the two secrets that let it
delete photos (`supabase/README.md`, "Erased after 30 days").

## Test

    node --test web/delete-account/logic.test.js

CI does not run it. To try the page, serve the folder (for example `npx serve web/delete-account`)
with a `config.js` for a test project. Deleting there really deletes that test account.

## What it does

Sign in with Google or Apple, what goes (`account_losses`), one tick, delete (the edge function
`delete-account`, or `delete_my_account` when that cannot be reached), sign out. Google and Apple open
as pages of their own, never in a frame, and come back with the session after the `#` of the address.
The page reads it once, clears the address, and holds the session in memory only. Signing in makes an
empty account when there was none: the page takes it away again (`leave_sign_up`) and says that there is
no account with this sign-in.
