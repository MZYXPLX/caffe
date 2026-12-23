# Setting up sign-in and notifications

Do parts A and B now, in order. Part C comes later. Allow about 45 minutes for A and B.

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
6. In the left menu click **Audience**. Under **Publishing status** click **Publish app**, then **Confirm**. The status should read **In production**. Without this, only people you list as testers are meant to use it.
7. In the left menu click **Data Access**, then **Add or remove scopes** (a scope is one thing the app may see). Tick the three ending in `userinfo.email`, `userinfo.profile` and `openid`. Click **Update**, then **Save**. Add nothing else.

**Do not add a logo yet.** A logo starts a Google review that needs web pages which are not up.

**Changing the support email later:** once mail to hello@thecommotion.app reaches you, make a Google account using that address, add it to this project as an owner (menu **IAM & Admin**, **IAM**, **Grant access**), sign in as it, then choose it under **Branding**, **User support email**, and **Save**.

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

Ask the PM before this step: the Supabase address in the web client may make Google ask for more.

**Part A is done when** Audience says **In production**, Google in Supabase is on and saved, and the PM has the three client IDs.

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

## C. Later (outline only, full steps will follow)

### C1. Android sign-in clients (later, when I send you two values)
The PM sends two SHA-1 values (fingerprints of the key that signs the Android app), saying which app each belongs to.
1. Google Cloud, **Clients**, **Create client**, **Android**: enter the package name and its SHA-1. One client for each pair.
2. Add the new client IDs to the end of **Client IDs** in Supabase (A5), with commas. **Save**.
3. Google Play signs the store version with its own key, so there will be one more SHA-1 and client after C3.

**Done when** Google sign-in works on an Android phone.

### C2. Apple (after Apple approves the account)
At `https://developer.apple.com/account`, under **Certificates, Identifiers & Profiles**:
1. **Identifiers:** an **App ID** for `app.thecommotion` and one for `app.thecommotion.staging`, each with **Sign In with Apple** and **Push Notifications** ticked.
2. A **Services ID** (used for Apple sign-in on Android), with the same Supabase callback address as in A3.
3. **Keys:** a **Sign in with Apple** key. The downloaded file is secret and can be downloaded only once. It is used to make a secret for Supabase that must be renewed every 6 months.
4. In Supabase, turn on **Apple** and enter the Services ID first, then the two app IDs.
5. A push key, added in Expo (**Credentials**, iOS). Secret.
6. Register your iPhone by opening a link the PM sends you on the iPhone.

**Done when** Apple sign-in and a test notification work on your iPhone.

### C3. Google Play (after the account is verified)
1. In `https://play.google.com/console`, **Create app**, named Commotion.
2. **Testing**, **Closed testing**: make a tester email list and upload the build the PM hands you.
3. Send testers the opt-in link. A personal account needs at least 12 testers opted in for 14 days in a row before the app can go public.

**Done when** the testers have installed the app and the 14 days are running.
