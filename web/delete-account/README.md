# The account deletion page

The web page Google Play asks for: a person deletes their Commotion account without the app (D114).
Static files, no build step, nothing loaded from anywhere else.

## Configure

1. Copy `config.example.js` to `config.js` and fill in the Supabase project URL and the publishable
   key (Supabase dashboard, Project settings, API keys). Never a secret or service role key.
   `config.js` is git-ignored.
2. In `index.html`, replace `https://YOUR-PROJECT.supabase.co` in the Content-Security-Policy meta tag
   with the same URL. Without this the browser blocks every request.
3. Fill in the gaps marked in square brackets in `index.html`: the developer name, why the copy is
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

Number, 6-digit code, what goes (`account_losses`), one tick, delete (`delete_my_account`), sign out.
The session is held in memory only. A code is asked for with `create_user: false`, so the page never
makes an account, and the screen reads the same whether or not the number has one. The sign-in service
itself may answer differently to someone who calls it directly; the page cannot change that.
