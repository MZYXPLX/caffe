# Commotion: account set-up for Meta, Google Play and Apple

This guide is for the person helping the project owner set up the accounts the Commotion app needs. Commotion is a phone app for cafés in Lahore. It sends sign-in codes by WhatsApp and will be published on Google Play and the Apple App Store.

## Before you start

- **The owner owns every account.** Set them up in the owner's name or the owner's business, with the owner present. Identity checks need their ID card, phone and payment card.
- **Never send passwords, tokens or codes by chat or email.** Keep them in a shared password manager (for example Bitwarden or 1Password).
- **The app is called Commotion** (chosen 16 Dec 2026; it was Caffe before). A trademark lawyer still has to clear the name, so don't create store listings, or anything else that locks it in, until the owner says it is cleared.
- **Some names still say `caffe`.** The message template names, the Supabase project and the Meta developer app keep the old name. Customers never see them. Type them exactly as written here.
- **Turn on two-step verification** on every account you create.

## Step 0: decide with the owner

1. **App name: Commotion**, once the lawyer has cleared it. It's needed for the stores, the WhatsApp display name and Meta business verification.
2. **Individual or company.**
   - **A company account is better if the owner has a registered business** (SECP registration or NTN).
     - Google Play skips the 14-day tester rule (see Google Play below).
     - The stores show the business as the seller.
     - Meta verification needs business documents anyway.
   - **Company accounts on Google and Apple need a D-U-N-S number.** It's free from Dun & Bradstreet and usually takes a few days, sometimes a few weeks. Apply early: <https://developer.apple.com/enroll/duns-lookup/>
3. **Domain and business email** on the final name, for example `hello@<name>.com`. Meta verification, the store listings and the privacy policy page all need them.

---

## 1. Meta: WhatsApp sign-in codes

**Already done**
- A Meta business portfolio exists under the temporary name "Caffe".
- A developer app called "Caffe Dev" exists at <https://developers.facebook.com>, with the WhatsApp use case added.
- The free test number exists, and the owner's phone is verified as a recipient.

**Open problem.** Meta says the "Hello World" test message was sent, but it never arrives.

### 1.1 Get the test message working
1. Open the app "Caffe Dev", then **Use cases**, **Customize**, **Step 1. Try it out**.
2. Update WhatsApp on the receiving phone, then click **Send message** again.
3. Add and verify a second phone number in the "To" list, and send to it.
4. Open WhatsApp Manager (<https://business.facebook.com/wa/manage/>) and look for any warning banners.
5. If it still fails, contact Meta developer support: <https://developers.facebook.com/support/>

### 1.2 Create the sign-in message template
In WhatsApp Manager, go to **Message templates**, then **Create template**, and set:

- **Category:** Authentication
- **Name:** `caffe_sign_in_code` (exactly this)
- **Language:** English
- **Code delivery:** Copy code, with the button text "Copy code"
- **Security recommendation:** tick "Add security recommendation"
- **Expiry:** tick "Add expiry time for the code" and set it to 10 minutes

Submit it, then wait for the status to show **Approved**.

### 1.2b Create the card invite template
When a barista adds a new customer by phone number, the customer gets this message. In **Message templates**, **Create template**, set:

- **Category:** Utility
- **Name:** `caffe_card_invite` (exactly this)
- **Language:** English
- **Body** (copy exactly, including the blank line):
  ```
  Commotion: {{1}} gave you a punch card. Sign in to the Commotion app with this number to see it: {{2}}

  You are getting this because you gave your number at the counter.
  ```
- **Sample values:** {{1}} `Grove Coffee`, {{2}} `https://example.com`

Submit it, then wait for **Approved**. If this template was already made with the old name, "Caffe:", make it again with this text.

### 1.3 Make a permanent access token
The token on the test page expires within a day. The app needs one that doesn't.

1. Open Business settings: <https://business.facebook.com/settings>
2. Go to **Users**, **System users**, **Add**. Name it "Commotion server" and give it the **Admin** role.
3. Click **Assign assets**:
   - the app "Caffe Dev", with full control;
   - the WhatsApp account, with full control.
4. Click **Generate token** and set:
   - **App:** Caffe Dev
   - **Expiry:** Never
   - **Permissions:** `whatsapp_business_messaging` and `whatsapp_business_management`
5. Save the token in the password manager straight away. Meta shows it only once.
6. Also save the **Phone number ID** from the Step 1 page. This is not the phone number itself.

The owner then enters both values in Supabase at <https://supabase.com/dashboard>:
- Open project **caffe-dev**, then **Edge Functions**, then **Secrets**.
- Add `WHATSAPP_ACCESS_TOKEN` (the token) and `WHATSAPP_PHONE_NUMBER_ID` (the ID).
- Tell the project manager when this is done, but don't send the values.

### 1.4 After the name is cleared
1. **Rename the portfolio:** Business settings, **Business info**.
2. **Business verification:** Business settings, **Security centre**, **Start verification**.
   - You need the legal business name, address, phone, and a website on the owner's domain showing the same name.
   - You also need one document in the business name: an SECP certificate of incorporation, an NTN or FBR certificate, or a utility bill.
   - It takes a few days to two weeks.
3. **Add the real WhatsApp number:** WhatsApp Manager, **Phone numbers**, **Add phone number**.
   - The number must not be on WhatsApp now. If it is, delete that WhatsApp account first.
   - It must be able to receive an SMS or a call.
   - The **display name** must match the app name on the website. Meta reviews it.
4. **Payment method:** WhatsApp Manager, **Billing**, add a card. Each sign-in code message is charged after the free allowance. Pakistan rates are on Meta's pricing page: <https://developers.facebook.com/docs/whatsapp/pricing/>

---

## 2. Google Play (Android)

**Cost:** US$25, paid once.
**Sign up:** <https://play.google.com/console/signup>

1. **Use a dedicated Google account** for the business, ideally on the business domain. Turn on two-step verification.
2. **Choose the account type**, as decided in Step 0.
   - **Personal:** Google requires a closed test before the app can go public, with at least 12 testers opted in for 14 days in a row. That adds at least two weeks before launch. Start finding 12 or more people with Android phones and Gmail accounts now. Rule: <https://support.google.com/googleplay/android-developer/answer/14151465>
   - **Organisation:** needs the D-U-N-S number, the business website, and a business email and phone. It's exempt from the 12-tester rule.
3. **Complete identity verification.** Google asks for ID documents, and the D-U-N-S number for organisations. It takes a few days.
4. **Don't create the app yet.** The package id (for example `com.<name>.app`) can never be changed after the first upload, so wait until the name is cleared.
5. **Invite the developer:** **Users and permissions**, **Invite new users**. The project manager will give you the email address. Give them permission to manage releases.

You don't need a payments or merchant profile. The app is free, with no purchases.

---

## 3. Apple App Store (iPhone)

**Cost:** US$99 a year.
**Enrol:** <https://developer.apple.com/programs/enroll/>
The easiest way is the **Apple Developer** app on an iPhone.

1. **Use an Apple ID** with two-factor authentication on. A dedicated one on the business email is best.
2. **Choose the account type:**
   - **Individual:** the store shows the owner's legal name as the seller.
   - **Organisation:** needs the D-U-N-S number, a legal business, a website, and someone with authority to sign for the business. Apple may phone to confirm. It takes a few days to two weeks.
3. **Accept the agreements** in App Store Connect: <https://appstoreconnect.apple.com>
4. **Don't create the app record yet.** The bundle id is permanent, so wait until the name is cleared.
5. **Invite the developer:** App Store Connect, **Users and Access**. The project manager will give you the email address. Give them the **App Manager** role.

No Mac is needed. The app is built in the cloud.

---

## 4. Hand back to the project manager

Send this list ticked. Put secrets in the password manager, never in chat.

| Item | Done? |
|---|---|
| App name confirmed by the owner: Commotion | 16 Dec 2026 |
| Name cleared by a trademark lawyer | |
| Individual or company decided; D-U-N-S applied for if company | |
| Meta: "Hello World" test message arrives | |
| Meta: template `caffe_sign_in_code` approved | |
| Meta: template `caffe_card_invite` approved | |
| Meta: permanent token and phone number ID entered in Supabase secrets | |
| Meta: business verification submitted (after the name) | |
| Meta: real WhatsApp number added, display name approved, card added | |
| Google Play: account created and identity verified | |
| Google Play: developer invited | |
| Google Play (personal account only): 12 or more testers lined up | |
| Apple: enrolment approved | |
| Apple: developer invited to App Store Connect | |

## 5. What the app needs from this side, and by when (D101)

Since 21 Dec 2026 the owner and the brain session do everything outside the app, and the PM builds the app only. This is the PM's one list. The dates assume each phone check comes back the same day; the job names are in `MILESTONES.md`, "First usable version". Secrets go into Supabase secrets or the password manager, never into chat or this repo.

| # | What the app needs | Where it goes | Needed for | About when |
|---|---|---|---|---|
| 1 | Two phones for the checks: one as the counter phone of a test café, one as the customer with a test number | The owner's hands | A1 onward | Now |
| 2 | Template `caffe_sign_in_code` approved. If Meta approved another name or language, the exact name and language code | Tell the PM | A4 | 24 Dec 2026 |
| 3 | Template `caffe_card_invite` approved, the same way | Tell the PM | A4 | 24 Dec 2026 |
| 4 | The permanent access token and the phone number ID | Supabase secrets `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, on `caffe-dev` first and on the production project at A5 | A4, A5 | 24 Dec 2026 |
| 5 | Only if Meta has not approved by 28 Dec 2026: the SMS provider's name, its API page, and its key in Supabase secrets | Tell the PM; key in Supabase secrets | A fallback job, half a day | 28 Dec 2026 |
| 6 | The domain, and a way to publish on it: one small page for links, and the file `/.well-known/assetlinks.json` that lets a link open the app | Tell the PM who publishes the files it hands over, or give access to the host | A4 (invite link), B4 (share link) | 24 Dec 2026 |
| 7 | The production app id (D42). It is permanent once uploaded to Google Play | Tell the PM | A5 | 28 Dec 2026 |
| 8 | Google Play: the app created in the Play Console with that id, a closed test track, and 12 or more testers who stay in for 14 days | Play Console | A5, A6 | 28 Dec 2026 |
| 9 | How the build reaches Google Play: the owner uploads the file the PM hands over, or a Play service account key is added in EAS | Tell the PM | A5 | 28 Dec 2026 |
| 10 | The addresses of the privacy policy and terms pages | Tell the PM; the Play listing needs them too | A5 | 28 Dec 2026 |
| 11 | The owner's word for a new build and for a production Supabase project. The PM gives the cost first | Tell the PM | A5 | 28 Dec 2026 |
| 12 | Each signed café's details: name, area, location, hours, card slots (6 to 12), reward text, staff names | Typed into the admin, never into the repo | A6 | 29 Dec 2026 |
| 13 | A WhatsApp number for help. The Help button stays hidden until there is one | Tell the PM | The closed test | 29 Dec 2026 |
| 14 | Two communities: name, about text, mark, the organisers' numbers; and each one's first event: host café, day, time, capacity | Entered by hand by the team, never into the repo | B5 | 4 Jan 2027 |
| 15 | The account deletion page, published on the domain, with an email address on the domain. Its text is in `ACCOUNT-DELETION-PAGE.md` | Give its address in the Play listing (Data safety) and tell the PM | A5 | 28 Dec 2026 |

Nothing is needed from Apple for the first version: it is Android first.

## Costs and timing at a glance

| Account | Cost | Usual wait |
|---|---|---|
| D-U-N-S number | Free | A few days to a few weeks |
| Meta business verification | Free | A few days to two weeks |
| WhatsApp messages | Charged per sign-in code after the free allowance | None |
| Google Play | US$25 once | A few days for verification, then 14 days of testing for personal accounts |
| Apple Developer | US$99 a year | 1 to 2 days for individuals, up to two weeks for organisations |
