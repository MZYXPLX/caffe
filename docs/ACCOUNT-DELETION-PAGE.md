# The account deletion page

Google Play asks every app with accounts for a web page where a person can ask for their account to be deleted without opening the app. The owner publishes this page with the domain and gives its address in the Play listing (Data safety, "Delete account URL"). The text below is the PM's draft of 23 Dec 2026 (D111), without the part on asking the team by WhatsApp or email, which the owner removed the same day (D112). Words in square brackets are for the owner to fill in.

It describes what the server does since migration `20261226110000_erase_accounts.sql`: the account is out of sight at once and erased for good after 30 days (the owner's direction of 23 Dec 2026, which changes D114). If that changes, change this page too. How a person proves it is them (the code) changes with the sign-in job.

---

## Delete your Commotion account

Commotion is an app by [the developer name shown on Google Play].

### In the app

1. Open Commotion and go to Profile.
2. Tap Delete account.
3. We send a 6-digit code to your mobile number. Enter it.

You are signed out at once on every phone, and nobody on Commotion can see your account any more. After 30 days it is erased for good.

### What goes at once

- Your name, mobile number, photo and sign-in
- Your punch cards and rewards. You cannot bring them back.
- Your XP and your places on the leaderboard
- Your reviews
- Your community memberships, your places at events and any announcements you wrote
- Your notifications and settings

### What is erased after 30 days

For 30 days we keep a copy of your account and your photos. Only the Commotion team can open it, never cafés, communities or other people. [Why 30 days: for the owner to fill in.] Then the copy, the photos and any reports about you are erased for good.

Copies of the whole database made for safety are overwritten within [30] days after that.

### What stays

- Visits, punches, rewards and event attendance, so that the totals of cafés and communities stay correct. They do not say who you are.
- If you worked at a café, the punches you gave, shown as "Former staff".
- If you reported a review or a person, the report, without your name. What you wrote in it is erased after 30 days.
- If your account was banned, a scrambled sign-in id. It does not show who you are. It only lets us refuse the same sign-in.

### Deleting less than the whole account

In the app you can change your name, hide yourself from the leaderboard and leave a community without deleting your account.

---

## For the owner before publishing

- Fill in the developer name.
- Fill in why the copy is kept for 30 days. Google Play's help page, read 23 Dec 2026, says the account and its data must be deleted when a person asks, and that some data may be kept for reasons such as security, fraud prevention or the law, if people are told.
- Somebody who is banned cannot sign in, so cannot delete their account in the app or on this page. The team can do it for them (`supabase/README.md`), but the page gives no way to ask. Decide on one, such as the support email.
- The 30 days for safety copies must match the production database's plan. The PM confirms it in A5.
- Open point (D112): this page now names only the way inside the app. Google Play requires the page to let a person ask for deletion without the app (its help page, read 23 Dec 2026). The team deleting on request is removed; a web page where the person enters their number and a 6-digit code and deletes the account themselves would cover it without any work for the team. Not built; the owner decides.
