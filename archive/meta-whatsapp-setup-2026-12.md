# Meta and WhatsApp set-up (archived 23 Dec 2026)

Not needed any more: sign-in is with Google and Apple, with no WhatsApp or SMS (D120). Moved here from `docs/ACCOUNTS.md` as it stood.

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

