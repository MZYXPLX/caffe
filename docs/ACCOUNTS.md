# Commotion: account set-up for the stores, the keys and the domain

This guide is for the owner, and for anyone helping them set up the accounts Commotion needs. Commotion is a phone app for cafés in Lahore, for iPhone and Android. People sign in with Google or Apple; it sends no WhatsApp or SMS codes (D120), so the Meta set-up is no longer needed (`archive/meta-whatsapp-setup-2026-12.md`).

Click-by-click steps for the sign-in and push keys (Google Cloud, Firebase, Apple) are in `docs/SETUP-KEYS.md`.

## Before you start

- **The owner owns every account.** Set them up in the owner's name or the owner's business, with the owner present. Identity checks need their ID card, phone and payment card.
- **Never send passwords, tokens, keys or codes by chat or email.** Paste them straight into the place that needs them, and keep a copy in a password manager.
- **Settled (D132):** the app is called Commotion, the domain is `thecommotion.app`, the app id is `app.thecommotion` on both platforms, and the support email is `hello@thecommotion.app` once the owner says it works.
- **The name is not cleared yet.** A trademark lawyer still has to look at it before launch. An app id cannot change after the first upload to a store.
- **Turn on two-step verification** on every account you create.
- **Individual or company.** The Play account is personal (D101). A company account needs a D-U-N-S number, which can take up to a few weeks.

---

## 1. Google Play (Android)

**Cost:** US$25, paid once.
**Sign up:** <https://play.google.com/console/signup>

1. **Use a dedicated Google account** for the business. Turn on two-step verification.
2. **Account type: personal.** Before the app can open to everyone, Google wants a closed test with at least 12 testers who stay in for 14 days in a row, and then a review that usually takes 7 days or less. Open testing comes only after that. Rule: <https://support.google.com/googleplay/android-developer/answer/14151465>
3. **Complete identity verification.** Google asks for ID documents, and may ask to check an Android phone.
4. **Create the app** with the name Commotion once the account is verified. The id `app.thecommotion` is set by the first upload and never changes.
5. **Line up testers:** about 20 people with Android phones, by the Google address they use on the phone. Someone who leaves and comes back starts the 14 days again.
6. **Invite the developer:** **Users and permissions**, **Invite new users**. The project manager gives the email address. Give them permission to manage releases.

You don't need a payments or merchant profile. The app is free and sells nothing itself; tickets for in-person events are paid straight to the organiser (D127).

---

## 2. Apple App Store (iPhone)

**Cost:** US$99 a year.
**Enrol:** <https://developer.apple.com/programs/enroll/>
The easiest way is the **Apple Developer** app on an iPhone. Start early: some people in Pakistan report delays, so the name and address must match the ID exactly.

1. **Use an Apple account** with two-factor authentication on.
2. **Choose the account type:**
   - **Individual:** the store shows the owner's legal name as the seller. No D-U-N-S number.
   - **Organisation:** needs the D-U-N-S number, a legal business, a website, and someone with authority to sign for the business.
3. **Accept the agreements** in App Store Connect: <https://appstoreconnect.apple.com>
4. **Once approved**, follow the Apple part of `docs/SETUP-KEYS.md`: the app id with Sign in with Apple and pushes, the keys, and the owner's iPhone. About 30 minutes. The Apple key for signing in on Android has to be renewed every 6 months.
5. **Invite the developer:** App Store Connect, **Users and Access**. The project manager gives the email address. Give them the **App Manager** role.

The pilot on iPhone goes through a TestFlight link. Anyone with the link can join, up to 10,000 people; Apple reviews the first build. No Mac is needed: the app is built in the cloud.

---

## 3. The domain

1. Buy `thecommotion.app` on Cloudflare.
2. Set up email forwarding for `hello@thecommotion.app`, and tell the project manager when it works. The app does not show it before that.
3. Tell the project manager who can publish on the domain.
4. The project manager drafts the pages: home, privacy, terms, account deletion, child safety. The owner sees them before they go live. The home page promises no launch date.

---

## 4. What the app needs from the owner, and by when

This is the project manager's one list, since 23 Dec 2026 (D119). It replaces the list of 21 Dec (D101).

| # | By | What | Needed for |
|---|---|---|---|
| 1 | 24 Dec 2026 | Apple: enrol, and say when it is approved | iPhone build, pushes, Apple sign-in |
| 2 | 25 Dec 2026 | Google Cloud: one project, the sign-in screen, and the keys for web, Android and iPhone (`SETUP-KEYS.md`). The owner pastes the secret into Supabase | Sign-in |
| 3 | 26 Dec 2026 | The domain, and who can publish on it | Sign-in screen, the pages, the printed QR code |
| 4 | 26 Dec 2026 | Apple, once approved: the app id, the keys and the owner's iPhone (`SETUP-KEYS.md`) | iPhone build |
| 5 | 28 Dec 2026 | Firebase: the Android push key, in the same Google project (`SETUP-KEYS.md`) | Notifications |
| 6 | 28 Dec 2026 | Google Play: account verified, app created, 12 or more Android testers | Google's 14-day test |
| 7 | 28 Dec 2026 | A yes to the pages on the domain | The sign-in screen's check by Google, the store listings |
| 8 | 29 Dec 2026 | Verification: the owner approves, 12 to 10 pm every day (answered) | Verification |
| 9 | With sign-in | The word for a production Supabase project, for Google's 14-day test. The project manager gives the cost first | The closed test |
| 10 | Before the pilot | Supabase Pro, from US$25 a month: the free plan pauses when idle and has no daily backups | The pilot |
| 11 | Before the pilot | A lawyer on the name, the verification videos and payments between users | The pilot |
| 12 | Before the pilot | Each signed café's details: name, area, location, hours, card slots (6 to 12), reward text, staff names. Typed into the admin, never into the repo | The pilot |
| 13 | Before the pilot | Two communities, their organisers and each one's first event. Entered by the team, never into the repo | The pilot |
| 14 | Before production | A WhatsApp number for help (7.10). The Help button stays hidden until there is one | Launch |

## 5. Costs and timing at a glance

| Account | Cost | Usual wait |
|---|---|---|
| Google Play | US$25 once | A few days for verification, then 14 days of testing and a review of about 7 days |
| Apple Developer | US$99 a year | Not stated by Apple; allow extra time |
| Domain | Set by Cloudflare, each year | None |
| Supabase Pro | From US$25 a month | None |
| Google Cloud and Firebase | Free for what Commotion uses | 2 to 3 working days for Google to check the name and logo on the sign-in screen |
