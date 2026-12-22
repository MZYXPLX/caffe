# The account deletion page

Google Play asks every app with accounts for a web page where a person can ask for their account to be deleted without opening the app. The owner publishes this page with the domain and gives its address in the Play listing (Data safety, "Delete account URL"). The text below is the PM's draft of 23 Dec 2026 (D111). Words in square brackets are for the owner to fill in.

It describes what the server does since pull request 179. If that changes, change this page too.

---

## Delete your Commotion account

Commotion is an app by [the developer name shown on Google Play].

### In the app

1. Open Commotion and go to Profile.
2. Tap Delete account.
3. We send a 6-digit code to your mobile number. Enter it.

Your account is deleted at once, on every phone you were signed in on.

### Without the app

Send a WhatsApp message to [help number] from the mobile number you signed up with, saying "Delete my account".

Or write to [email address] with your mobile number. We send a message to that number to check that it is you.

We delete the account within [7] days and tell you when it is done.

### What is deleted

- Your name, mobile number, photo and sign-in
- Your punch cards and rewards. They cannot be brought back.
- Your XP and your places on the leaderboard
- Your reviews
- Your community memberships, your places at events and any announcements you wrote
- Your notifications and settings

### What we keep

We keep a record that a visit, a punch, a reward or an event attendance took place, so that a café's and a community's totals stay correct. Nothing in that record says who you are: your name and number are gone from it.

If you reported a review, the report stays, without your name.

If you worked at a café, the punches you gave stay, shown as "Former staff".

Copies of the database made for safety are overwritten within [30] days.

### Deleting less than the whole account

In the app you can change your name, hide yourself from the leaderboard and leave a community without deleting your account.

---

## For the owner before publishing

- Fill in the developer name, the WhatsApp help number (`ACCOUNTS.md`, section 5, item 13) and an email address on the domain.
- The 7 days is the PM's suggestion. Choose a number the team can keep.
- The 30 days for safety copies must match the production database's plan. The PM confirms it in A5.
- Requests that come this way need a way for the team to delete an account that keeps the café's totals, as the app does. Deleting a person by hand in the database dashboard wipes that history. An admin page for it is being built.
