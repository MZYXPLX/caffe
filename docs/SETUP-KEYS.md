# Setting up sign-in and notifications

Do parts A and B now, in order. Allow about 45 minutes for them. Parts C and D come when the PM says so, and part E later.

**Words used here**
- **Client ID:** a public label for one app. Safe to send in chat.
- **Client secret** and **private key:** passwords for your project. Never paste either into any chat, email or message, including to the PM. If you do by mistake, say so, and it will be replaced.
- **Supabase:** the service that holds the app's data. Only the **test** project exists today.

Screens change from time to time. If a button is not where this says, send a screenshot (never one showing a secret).

## A. Google Cloud (sign in with Google)

Use one Google account for everything here. Your support email is shown to people who sign in, so an account made for Commotion is better than a personal one.

### A1. Make the project
1. Open `https://console.cloud.google.com/projectcreate` and sign in. Accept the terms if asked.
2. In **Project name** type:
```
Commotion
```
3. Leave **Location** as it is. Click **Create**.
4. At the top of the page, click the project picker and choose **Commotion**. Check it shows Commotion before every step below.

### A2. Set up the sign-in screen
1. Open `https://console.cloud.google.com/auth/overview` and click **Get started**.
2. **App Information:** in **App name** type `Commotion`. In **User support email** choose your address from the list. It can only offer the account you are signed in with (or a Google Group you manage). Click **Next**.
3. **Audience:** choose **External**. Click **Next**.
4. **Contact Information:** type the email address you read. Google sends warnings there. Do not use hello@thecommotion.app yet, because it cannot receive mail. Click **Next**.
5. **Finish:** tick the box agreeing to the Google API Services User Data Policy, click **Continue**, then **Create**.
6. Leave **Audience**, **Publishing status** on **Testing** for now. Since autumn 2026 Google opens **Publish app** only when the **Branding** page is complete, and that needs web pages which are not up. It does not hold anything back: Google's limits for Testing (a list of testers, a warning, signing in again after 7 days) do not apply to an app that asks only for name, email and profile, as ours does. Publishing is part of "Later: brand verification" below, and must be done before the launch.
7. In the left menu click **Data Access**, then **Add or remove scopes** (a scope is one thing the app may see). Tick the three ending in `userinfo.email`, `userinfo.profile` and `openid`. Click **Update**, then **Save**. Add nothing else.

**Do not add a logo yet.** A logo starts a Google review that needs web pages which are not up.

**Changing the support email later:** once mail to hello@thecommotion.app reaches you, make a Google account using that address, add it to this project as an owner (menu **IAM & Admin**, **IAM**, **Grant access**), sign in as it, then choose it under **Branding**, **User support email**, and **Save**.

**In A3, A4 and E1**, a new client shows the box **Use this client for an AI-powered agent**. Leave it **unticked**. It is for programs that act for a person by themselves; ours only lets people sign in.

### A3. Make the web client
1. In the left menu click **Clients**, then **Create client**.
2. **Application type:** **Web application**.
3. **Name:**
```
Commotion web (test)
```
4. Under **Authorized redirect URIs** click **Add URI** and paste exactly:
```
https://vfnsrvfjghouoldjxmpr.supabase.co/auth/v1/callback
```
5. Leave **Authorized JavaScript origins** empty. Click **Create**.
6. A box shows the **Client ID** and **Client secret**. **Keep it open and do A5 step 1 to 4 now in another tab.** Google shows the secret in full only this once. If you lose it, open the client and add a new secret.

### A4. Make the two iPhone clients
1. **Clients**, **Create client**, **Application type:** **iOS**.
2. **Name:** `Commotion iPhone`. **Bundle ID** (the app's permanent name):
```
app.thecommotion
```
3. Leave **App Store ID** and **Team ID** empty. Click **Create**. Copy the Client ID.
4. Do it again with **Name** `Commotion iPhone test` and **Bundle ID**:
```
app.thecommotion.staging
```

### A5. Put the values into Supabase
1. Open `https://supabase.com/dashboard/project/vfnsrvfjghouoldjxmpr/auth/providers` (the menu path is **Authentication**, **Sign In / Providers**). Click **Google**.
2. Turn on **Enable Sign in with Google**.
3. In **Client IDs** paste the three client IDs on one line, **web first**, with commas and no spaces:
```
WEB_CLIENT_ID,IPHONE_CLIENT_ID,IPHONE_TEST_CLIENT_ID
```
4. In **Client Secret (for OAuth)** paste the web client secret. This is the only place it goes.
5. Turn on **Skip nonce checks**. The iPhone needs this (a nonce is a one-time check value the iPhone sign-in does not hand to the app). It applies to all Google sign-ins on this project and is slightly less strict.
6. Leave **Allow users without an email** off. Click **Save**.

### A6. Send the PM
Send the three client IDs, each with its name (web, iPhone, iPhone test). Each ends in `.apps.googleusercontent.com`. These are safe to send.

**Never send** the client secret, or the file from **Download JSON** (it contains the secret). Delete that file if you downloaded it.

### Later: brand verification
This is Google checking your name and logo. Until it passes, Google's sign-in screen may show the Supabase web address instead of "Commotion". Do it after the home page and privacy page are live on thecommotion.app:
1. Prove you own the domain at `https://search.google.com/search-console`, with the same Google account.
2. In **Branding**, add the logo, **Application home page**, **Application privacy policy link** and, under **Authorized domains**, `thecommotion.app`. Click **Save**.
3. Click **Verify Branding**, and when it passes, **Publish branding** (within 7 days).
4. In **Audience**, click **Publish app**, then **Confirm**. The status should read **In production**.

Ask the PM before this step: the Supabase address in the web client may make Google ask for more.

**Part A is done when** Google in Supabase is on and saved, and the PM has the three client IDs. Audience still says **Testing**, which is right until the website is up.

## B. Firebase (notifications on Android)

Firebase is Google's service that delivers notifications to Android phones.

### B1. Add Firebase to the same project
1. Open `https://console.firebase.google.com`, signed in with the same account.
2. Start a new project, and at the bottom of that page click **Add Firebase to Google Cloud project**.
3. Type `Commotion`, choose it from the list and click **Open project**. Accept the Firebase terms if asked.
4. Follow the screens. When it offers **Google Analytics**, turn it **off**. Finish.

Do not create a second project with the same name. Choose the one from part A.

### B2. Add the two Android apps
1. On the project's first page click the **Android** icon (or **Add app**, then Android).
2. **Android package name:**
```
app.thecommotion
```
3. **App nickname:** `Commotion`. Leave the SHA-1 box empty. Click **Register app**.
4. Skip the remaining screens (**Next**, then **Continue to console**). They are for the PM.
5. Click **Add app**, choose Android, and repeat with nickname `Commotion test` and package name:
```
app.thecommotion.staging
```

### B3. Get google-services.json
1. Click the gear beside **Project Overview**, then **Project settings**. On the **General** tab, under **Your apps**, click either Android app.
2. Click **google-services.json** to download it. Do this after both apps are added, so one file covers both.
3. This file is **not secret**. Keep its name exactly, then attach it in chat to the PM, or tell the PM it is in your Downloads folder.

### B4. Make the notification key and give it to Expo
This file **is secret**. Do all of this yourself. Never attach it to chat or put it in the project folder.
1. In Firebase, **Project settings**, **Service accounts** tab, click **Generate new private key**, then **Generate key**. A `.json` file downloads.
2. Open `https://expo.dev`, sign in, and open the project **caffe** (the app's old name).
3. Click **Project settings**, then **Credentials**.
4. Under **Android**, choose `app.thecommotion.staging`. If it is not listed, click **Add application identifier** and type it.
5. Under **Service credentials**, **FCM V1 service account key**, click **Add a service account key**. Under **Upload new key**, choose the file you downloaded and save.
6. Repeat steps 4 and 5 for `app.thecommotion`, choosing the key you already uploaded.
7. Delete the downloaded key file, and empty the Recycle Bin. You can always make a new one.

If Google says key creation is blocked by a policy, stop and tell the PM.

**Part B is done when** the PM has `google-services.json` and both app names in Expo show an FCM V1 key.

## C. Supabase settings (test project)

**Wait for the PM to say the new server work is on the test project.** Before that, the things named below do not exist. Do the steps in this order. Allow about 30 minutes.

All of this is in the test project, at `https://supabase.com/dashboard/project/vfnsrvfjghouoldjxmpr`. The production project will need the same steps later.

Where a step says "may be named", the label could not be checked against Supabase's pages. If you cannot find it, send the PM a screenshot that shows no secret.

### C1. The two secrets in the Vault
The Vault is Supabase's locked store. It comes first because without these two values no notification goes out, no file is erased, and new sign-ups can fail.

1. Open the Vault (the menu may be named **Integrations**, **Vault**, or **Project Settings**, **Vault**).
2. If `project_url` and `service_role_key` are both already listed, go to C2. If one is there, add only the other.
3. Click the button to add a secret (it may be named **Add new secret**).
4. In **Name** (the label may differ) type:
```
project_url
```
5. In the value box paste:
```
https://vfnsrvfjghouoldjxmpr.supabase.co
```
6. Save. You should see `project_url` in the list.
7. In a second browser tab, open **Settings**, **API Keys**.
8. Find **Secret keys** (the section may be named differently) and copy the secret key, which starts `sb_secret_`. Use the copy button and do not reveal it on screen.
9. Back in the Vault tab, add another secret. In **Name** type:
```
service_role_key
```
10. Paste the key into the value box and save. You should see both names in the list.
11. Copy any other piece of text, so the key is no longer on your clipboard.

**This key can read and change everything.** It goes from the API Keys page to the Vault page and nowhere else: never into a chat, a file, an email or a screenshot. If it does, tell the PM and it will be replaced.

### C2. The sign-up check ("Before User Created")
This refuses banned people and sign-ups by email address. **Do it before turning on Email in C3**, or for a while anybody could make an account with an email address.

1. Click **Authentication**, then **Hooks** (it may be named **Auth Hooks**).
2. Click the button to add a hook (it may be named **Add a new hook**) and choose **Before User Created**.
3. For the type, choose **Postgres** (it may be shown as **SQL**).
4. For the schema, choose `private`.
5. For the function, choose `before_user_created`.
6. Make sure the hook is switched on, then save (the button may be named **Create hook**). You should see **Before User Created** listed as enabled.

If `before_user_created` is not offered, stop and tell the PM.

### C3. Sign-in providers
1. Click **Authentication**, **Sign In / Providers**.
2. Click **Google**. Check it is still on, with the three client IDs (A5). Change nothing.
3. **Apple waits for the Apple account.** Skip it now. It is step E2.
4. Click **Email**. Turn on the switch for the email provider (it may be named **Enable Email provider**). Change nothing else there. Click **Save**. You should see Email marked as enabled.

Email is for the hidden test logins only. The app and the check in C2 do not let anyone else sign up with it.

### C4. Sign-up settings and addresses
1. On **Sign In / Providers**, turn on **Allow manual linking**. This lets a person add Google or Apple to the account they already have.
2. Turn on **Allow new users to sign up** (or check it is on).
3. Save (the button may be named **Save changes**).
4. Under **Authentication**, click **URL Configuration**.
5. In **Site URL** type this, then save:
```
https://thecommotion.app
```
6. Under **Redirect URLs**, click the button to add an address (it may be named **Add URL**), paste this, and save. It is for the app:
```
caffe://**
```
   This wildcard is for the test project only. On production the app's address is exactly `caffe://sign-in/return` ([PRODUCTION.md](PRODUCTION.md) step 6).
7. Add this one the same way. It is for the admin when it runs on a computer:
```
http://localhost:3000/auth/callback
```

Both should show in the list, exactly as written. Two more come later, when the PM sends them: the page for deleting an account, and the admin once it is on the web (its address ends `/auth/callback`).

### C5. Realtime
Realtime is what delivers chat messages as they arrive.

1. Open **Realtime**, then its **Settings** page.
2. Turn **Allow public access** off (the full label may be **Allow public access to channels**).
3. Save (the button may be named **Save changes**). The switch should stay off when you reload the page.

### C6. Secrets of the server functions
1. Open `https://supabase.com/dashboard/project/vfnsrvfjghouoldjxmpr/functions/secrets` (**Edge Function Secrets**).
2. In **Key** type:
```
WEB_ORIGINS
```
3. In **Value** type this, the web address allowed to ask for an account to be deleted:
```
https://thecommotion.app
```
4. Click **Save**. You should see `WEB_ORIGINS` in the list.

The rest wait for the Apple account. After E2, add each in the same way:

| Key | What the value holds | Secret? |
|---|---|---|
| `APPLE_TEAM_ID` | The 10 character Team ID of your Apple developer account | No |
| `APPLE_KEY_ID` | The Key ID of the Sign in with Apple key | No |
| `APPLE_APP_ID` | `app.thecommotion.staging` (on production, `app.thecommotion`) | No |
| `APPLE_SERVICES_ID` | The Services ID you made in E2, for example `app.thecommotion.web` | No |
| `APPLE_PRIVATE_KEY` | Everything in the downloaded `.p8` file, including the BEGIN and END lines. Open it with Notepad and copy all of it | **Yes** |

Until they are there, deleting an account still works, but the link with Apple is not ended. `EXPO_ACCESS_TOKEN` is optional: skip it unless the PM asks.

### C7. The list of refused words
These words are refused in names, reviews and replies, community pages, announcements, events, prompt answers, hangouts and messages. Only whole words count: "cat" does not refuse "category". Leave out words that are also ordinary names. The repository is public and holds only a made-up stand-in. **The real list never goes in the repository, a pull request or a chat with the PM.** Keep your own copy somewhere private.

1. Click **SQL Editor** and open a new query.
2. Paste this, and replace the two examples with your own words or phrases. Each goes in its own quotes and brackets, with a comma between. Write an apostrophe twice (`''`).
```
insert into private.blocked_words (word) values ('first word'), ('a few words together') on conflict do nothing;
delete from private.blocked_words where word = 'blockedwordexample';
```
3. Click **Run**. You should see that it succeeded. If the editor warns that the query deletes rows, confirm it.
4. To check, replace the text with this and click **Run**. You should see your words.
```
select word from private.blocked_words order by word;
```
5. Delete the query from the editor's list if it was saved there, and do not send a screenshot of it.

To add more later, run the first line again with the new words.

### C8. Make yourself the first member of the team
Do this after Google works and the PM has given you the admin (running, with its address).

1. In **SQL Editor**, open a new query. Paste this and replace `YOUR NAME` with your own name or sign-in address, typed by you. It is only a note of who the code is for.
```
select private.new_role_link('team', 'YOUR NAME');
```
2. Click **Run**. The result holds a `code`.
3. On the admin's sign-in page, open **I have a one-time code to join the team**, type the code, and sign in with Google.
4. The next page shows whom the code is for and which account you used. Check both, then press **Join the team**.

The code works once, for 7 days. **Never send it to anyone:** whoever uses it joins the team.

**Part C is done when** C1 to C5, C7 and C8 are done and `WEB_ORIGINS` is saved. Tell the PM "done". There is nothing else to send.

## D. Expo (notifications)

Expo is the service that sends the app's notifications. Both keys here **are secret**. You upload them yourself on `https://expo.dev` and never send them to anyone.

### D1. Android: the Firebase key
This is step B4. If both app names already show an FCM V1 key, there is nothing to do. To check: `https://expo.dev`, project **caffe**, **Project settings**, **Credentials**, **Android**, then each app name.

### D2. iPhone: Apple's push key
**Waits for the Apple account.**

1. At `https://developer.apple.com/account`, under **Certificates, Identifiers & Profiles**, click **Keys**, then the **+** button.
2. Type the key name `Commotion push`, and tick **Apple Push Notifications service (APNs)** (if it asks for more choices, ask the PM).
3. Click **Continue**, then **Register**.
4. Click **Download**. Apple gives the file only once. Note the **Key ID** shown, and your **Team ID**.
5. On `https://expo.dev`, open the project **caffe**, **Project settings**, **Credentials**.
6. Under **iOS**, choose `app.thecommotion.staging`. If it is not listed, add it (the button may be named **Add application identifier**).
7. Find the push key part (it may be named **Push Key** under **Service credentials**) and click to add a key (it may be named **Add a push key**).
8. Upload the `.p8` file, type the **Key ID** and **Team ID** if asked, and save. You should see the Key ID shown for the app.
9. Do steps 6 to 8 for `app.thecommotion`, choosing the key you already uploaded.
10. Move the file to where you keep passwords, and delete it from Downloads and the Recycle Bin.

If Expo's page does not offer this, tell the PM. There is another way, run from the PM's computer with you signing in.

## E. Later

### E1. Android sign-in clients
A SHA-1 is the fingerprint of the key that signs an Android app. It is in every copy of the app, so it is not a secret. The keys themselves are in the owner's Expo account.

| Name | Package name | SHA-1 |
|---|---|---|
| Commotion Android test | `app.thecommotion.staging` | `95:45:E5:18:AB:18:B6:68:14:37:DE:4B:F0:B7:78:FC:8A:15:74:1E` |
| Commotion Android | `app.thecommotion` | `53:59:AA:10:55:B4:0E:42:0C:EF:5F:14:E3:B0:DB:64:1B:A1:2D:44` |

1. Google Cloud, **Clients**, **Create client**, **Android**: enter the name, the package name and its SHA-1. One client for each row. Skip **Verify ownership**, which is optional.
2. Add the new client IDs to the end of **Client IDs** in Supabase (A5), with commas. **Save**.
3. Google Play signs the store version with its own key, so there will be one more SHA-1 and client after E3.

**Done when** Google sign-in works on an Android phone.

### E2. Apple sign-in (after Apple approves the account)
At `https://developer.apple.com/account`, under **Certificates, Identifiers & Profiles**:
1. **Identifiers:** an **App ID** for `app.thecommotion` and one for `app.thecommotion.staging`, each with **Sign In with Apple** and **Push Notifications** ticked.
2. **Identifiers:** a **Services ID**, for example `app.thecommotion.web` (used for Apple sign-in on Android and the web). Turn on **Sign In with Apple** for it and click **Configure**. Choose the app `app.thecommotion`. In the domain box type `vfnsrvfjghouoldjxmpr.supabase.co`. In the return address box type:
```
https://vfnsrvfjghouoldjxmpr.supabase.co/auth/v1/callback
```
3. **Keys:** a **Sign in with Apple** key. Download the `.p8` file. It is **secret** and can be downloaded only once. Keep it with your passwords. Note its **Key ID** and your **Team ID**.
4. In Chrome or Firefox (not Safari), open `https://supabase.com/docs/guides/auth/social-login/auth-apple` and find the tool that makes the secret. Give it your **Team ID**, the Services ID and the `.p8` file, and make the secret. The page says no keys leave your browser. Do not send the secret to anyone.
5. **Put a reminder in your calendar for 5 months from today.** The secret lasts 6 months at most, and then Apple sign-in on Android and the web stops.
6. In Supabase, **Authentication**, **Sign In / Providers**, click **Apple** and turn it on (the switch may be named **Enable Sign in with Apple**).
7. In **Client IDs** paste, with the Services ID first:
```
app.thecommotion.web,app.thecommotion,app.thecommotion.staging
```
8. In the secret box (it may be named **Secret Key (for OAuth)**) paste the secret from step 4. Click **Save**.
9. Add the five `APPLE_` secrets (C6), then the push key (D2).
10. Register your iPhone by opening a link the PM sends you on the iPhone.

**Done when** Apple sign-in and a test notification work on your iPhone.

### E3. Google Play (after the account is verified)
1. In `https://play.google.com/console`, **Create app**, named Commotion.
2. **Testing**, **Closed testing**: make a tester email list and upload the build the PM hands you.
3. Send testers the opt-in link. A personal account needs at least 12 testers opted in for 14 days in a row before the app can go public.

**Done when** the testers have installed the app and the 14 days are running.

## Summary of parts C and D

Times are rough.

| Step | Who | How long | What it unlocks |
|---|---|---|---|
| C1 Vault secrets | Owner | 5 min | Erasing photos, pushes |
| C2 Sign-up check | Owner | 3 min | Safe sign-up, needed before email |
| C3 Providers | Owner | 5 min | Sign-in with Google (and test logins) |
| C4 Linking and addresses | Owner | 5 min | Sign-in with Google, in the app and the admin |
| C5 Realtime | Owner | 2 min | Keeps chat private |
| C6 Function secrets | Owner | 3 min now, 5 min after Apple | Deleting an account from the web; ending the Apple link |
| C7 Refused words | Owner or team | As long as the list takes | Everything people write for others filtered |
| C8 First team member | Owner, after the PM gives the admin | 5 min | The admin |
| D1 Firebase key | Owner (step B4) | 2 min to check | Pushes on Android, including chat |
| D2 Apple push key | Owner, after Apple | 10 min | Pushes on iPhone, including chat |
