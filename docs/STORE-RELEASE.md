# Releasing Commotion on Google Play and the App Store

The whole procedure from start to end: accounts, builds, testing, review, launch day and later updates. Written 29 Dec 2026 against `main` at `00bfea06`. Nothing here has been done yet unless it says so.

This page gives the order. The details stay in one place each:

| For | Read |
|---|---|
| Opening the accounts, costs, dates | [ACCOUNTS.md](ACCOUNTS.md) |
| Sign-in and push keys, click by click | [SETUP-KEYS.md](SETUP-KEYS.md) |
| The production and review servers | [PRODUCTION.md](PRODUCTION.md) |
| Text, forms, screenshots, reviewer notes | [STORE-LISTINGS.md](STORE-LISTINGS.md) |
| Test builds and EAS commands | [PREVIEWS.md](PREVIEWS.md) |

**Who:** **Owner** is the project owner, **PM** the project manager session, **Release** whoever looks after the stores. Uploading a production build, sending for review and releasing each need the owner's word first.

**Secrets:** passwords, `.p8` files, the Google service account file and reviewer passwords go in the password manager and the console that needs them. Never in this public repository, a chat or a screenshot.

## The route at a glance

| Stage | Google Play | App Store | Usual wait |
|---|---|---|---|
| 1. Account | Personal, US$25 once | US$99 a year | Play: a few days. Apple: not stated |
| 2. Ready to submit | Server, website, email, forms | The same | Our own work |
| 3. Store entry | Create app | Create app record | Same day |
| 4. Production build | `.aab` file | `.ipa` file | Same day |
| 5. Testing | Internal, then closed: 12 testers for 14 days in a row | TestFlight | Play: 14 days or more. Apple: first external build may be reviewed |
| 6. Permission to go public | Apply for production access | Not needed | Play: usually 7 days or less |
| 7. Store review | Up to 7 days, sometimes longer | 90% within 48 hours, Apple says | |
| 8. Release | Both on one day (D133) | Both on one day (D133) | Apple: up to 24 hours to appear |

**Google Play sets the date.** The earliest Android launch is the day the 12th tester joins, plus 14 days, plus about 7 days for the application, plus the store review. Every day the closed test starts later moves the launch by a day.

## 1. Accounts

- [ ] Owner: Google Play account open, identity verified ([ACCOUNTS.md](ACCOUNTS.md) 1).
- [ ] Owner: ask the lawyer whether Apple may want a company account, because the app takes a video of a face (rule 5.1.1(ix), [STORE-LISTINGS.md](STORE-LISTINGS.md) 7). Do this **before** enrolling.
- [ ] Owner: Apple Developer membership approved ([ACCOUNTS.md](ACCOUNTS.md) 2) and the agreements accepted in App Store Connect.
- [ ] Owner: Release invited to both. Play Console: permission to manage releases, testers and the store presence. App Store Connect: **App Manager**.
- [ ] Release: access to the `@mzyxplx/caffe` project on Expo. `npx -y eas-cli whoami` names an account that has it.
- [ ] Owner: about 20 Android testers, by the Google address they use on the phone.

**The app id is permanent.** `app.thecommotion` can never change after the first upload. The name still needs a trademark lawyer: get that answer before stage 4.

## 2. Ready to submit

Do not make the first store build until these are true. Those marked **test** are needed for Google's closed test as well; the rest before the store review.

**Server and services**
- [ ] **test** Production Supabase project running and checked ([PRODUCTION.md](PRODUCTION.md) 0 to 8).
- [ ] **test** Production values on EAS ([PRODUCTION.md](PRODUCTION.md) 12).
- [ ] **test** Google sign-in works for `app.thecommotion`.
- [ ] Apple sign-in works, on a real iPhone and on Android. Its secret lasts 6 months at most: put the end date in the calendar.
- [ ] Review project filled, with its two accounts ([PRODUCTION.md](PRODUCTION.md) 9).
- [ ] Google's sign-in screen published and its brand check passed ([SETUP-KEYS.md](SETUP-KEYS.md), "Later: brand verification").

**Website and contact** (`thecommotion.app` answered nothing on 29 Dec 2026)
- [ ] **test** Privacy page live. Play asks for its address in the forms.
- [ ] Live pages: home, support with real contact details, terms, account deletion, child safety.
- [ ] The account deletion page works without the app. Google requires that.
- [ ] `hello@thecommotion.app` receives mail.
- [ ] `apple-app-site-association` and `assetlinks.json` served with the production ids ([native.md](contracts/native.md), "Ids and links").

**The app**
- [ ] The launch changes that must be in the first version are in ([LAUNCH-CHANGES.md](LAUNCH-CHANGES.md)). What a build leaves out is in `app/src/lib/firstVersion.ts`.
- [ ] The crash while sending the verification video is fixed ([STATUS.md](STATUS.md)). A reviewer who meets a crash refuses the app.
- [ ] Hidden features are switched on or taken out of the build (Apple 2.3.1).
- [ ] `version` in `app/app.config.ts` is the public number, for example `1.0.0`. It is `0.1.0` today.
- [ ] The list of refused words is filled in, and Help has a contact.
- [ ] Sentry's address is set before the build, and the privacy answers changed to match.
- [ ] Tried on real phones: both sign-ins, a scan between two phones, a photo, the verification video, a push if pushes are on, deleting an account, and a 32-bit Android phone.

## 3. Create the app in each store

### Google Play
1. Owner: [Play Console](https://play.google.com/console), **Create app**. Name `Commotion`, type **App**, price **Free**.
2. Release: fill in every item under **Set up your app** on the dashboard from [STORE-LISTINGS.md](STORE-LISTINGS.md) 3 and 4: privacy policy, app access, ads, content rating, target audience, data safety, and the rest. Closed testing opens only when set-up is finished.
3. Release: the store listing from [STORE-LISTINGS.md](STORE-LISTINGS.md) 1 and 5.

### App Store
1. Owner: the app id `app.thecommotion` exists at Apple ([SETUP-KEYS.md](SETUP-KEYS.md) E2, step 1).
2. Release: [App Store Connect](https://appstoreconnect.apple.com), **Apps**, **+**, **New App**. iOS, `Commotion`, English (UK), bundle id `app.thecommotion`, and an SKU, which is any private label, for example `commotion-ios`. The name must be free in the App Store.
3. Release: under **App Information**, note the **Apple ID**, a number. EAS calls it `ascAppId`. It is not a secret.
4. PM: put the same number in the "Update" button on iPhone (`storeLink()` in `app/src/components/states/UpdateGate.tsx`), which opens the App Store's front page until then.
5. Release: the listing, App Privacy and age rating from [STORE-LISTINGS.md](STORE-LISTINGS.md) 2, 3 and 5.
6. Owner: answer the **trader status** question (EU Digital Services Act). Apple asks for it even when the app is not sold in the EU.

### Countries
Suggested: **Pakistan only** in both stores. All cafés are in Lahore, and it keeps the first release small. The owner decides.

## 4. Production build

### Once, before the first one
1. PM: add the submit settings to `app/eas.json`, with the number from stage 3:

   ```json
   "submit": {
     "production": {
       "android": { "track": "internal", "releaseStatus": "draft" },
       "ios": { "ascAppId": "<Apple ID number>" }
     }
   }
   ```

   **Do this together with the next native build.** Changing `eas.json` or `version` changes the fingerprint, so preview updates stop reaching the installed test app until it has a new build ([PREVIEWS.md](PREVIEWS.md)).
2. Owner: a Google service account, so that EAS can upload to Play. Follow [Expo's steps](https://github.com/expo/fyi/blob/main/creating-google-service-account.md). Give it only app access, releases, testing tracks and store presence, for this app. Upload its JSON file on expo.dev under **Credentials**, Android, `app.thecommotion`. The file is a secret. Without it, upload the `.aab` by hand in Play Console.
3. Owner: the first iPhone production build, in a real terminal, because it asks for the Apple sign-in and makes the certificate:

   ```sh
   npx -y eas-cli build --platform ios --profile production
   ```

### Every time
From `app/`, on an up to date `main` with green checks, after `npm ci`:

```sh
EAS_BUILD=true APP_ENV=prod npx expo config --type public
```

It must print the config, not "Not ready to build". Check the name, the id `app.thecommotion` and the version. Then:

```sh
npx -y eas-cli build --platform all --profile production --non-interactive
```

EAS raises the build number by itself. Only `version` is raised by hand.

Write down for each release: version, both build numbers, the commit.

**What the stores accept, checked 29 Dec 2026.** Play: Android 16 (API 36) or higher; Expo SDK 58 targets 36. Apple: Xcode 26 or later with the iOS 26 SDK; SDK 58 needs Xcode 26.4. Both limits rise about once a year, so check again before the build.

## 5. Testing

### Google Play
1. Release: upload.

   ```sh
   npx -y eas-cli submit --platform android --profile production --latest
   ```

   It arrives as a draft under **Testing**, **Internal testing**. On the first release, accept **Play App Signing**.
2. Owner, straight after the first upload: open the app signing page in Play Console and copy the **app signing key certificate**, not the upload key.
   - **SHA-1:** a new Android client in Google Cloud ([SETUP-KEYS.md](SETUP-KEYS.md) E1, E3).
   - **SHA-256:** into `assetlinks.json`.

   Google sign-in and app links fail in every copy installed from Play until this is done, even though the same build works when installed directly.
3. Release: roll out to internal testing, install it **from Play**, and test sign-in, a link and a scan.
4. Release: **Closed testing**, create a track, add the testers' email list, promote the build, and send the opt-in link.
5. Write down the day the **12th** tester opted in. That is day 1.

**Rules of the 14 days:** at least 12 people stay opted in for 14 days in a row. Somebody who leaves and returns starts again, which is why 20 are wanted. Google also looks at whether they really used the app. Uploading a better build during the test is fine.

**Keep notes from day 1.** Google asks for them afterwards: how testers were found, which features they used, what they said, and what was changed because of it.

### App Store: TestFlight
1. Release: upload. It shows in TestFlight after about 10 to 15 minutes.

   ```sh
   npx -y eas-cli submit --platform ios --profile production --latest
   ```

2. Read Apple's email about the upload. It may ask for a microphone sentence ([STORE-LISTINGS.md](STORE-LISTINGS.md), rule 5.1.1(ii)).
3. **Internal testers** (up to 100, people in App Store Connect): at once, no review.
4. **External testers** (up to 10,000): make a group, fill in the test information and the reviewer login, send the first build for Apple's beta review, then switch on the **public link**.
5. A TestFlight build stops working after **90 days**. If the pilot runs longer, upload a new one in time.

## 6. Google Play: ask for production access

1. After the 14 days: **Dashboard**, **Apply for production**.
2. Answer from the notes: the closed test, the app and who it is for, and why it is ready.
3. Usually answered within 7 days. If Google says no, keep the test running, do what it names and apply again. Do not remove testers before the answer.

## 7. Send for review

### Check first
- [ ] The listing, the reviewer notes and the build describe the same features.
- [ ] The review database was loaded again today (`supabase/review/load.sql`), and is loaded every ten days while a review is open.
- [ ] Release signed in with the reviewer login **on the build being sent** and followed every line of the notes.
- [ ] The check-in video opens for somebody who is not signed in to anything.
- [ ] Every web address in the listing opens on a phone.
- [ ] Screenshots come from this build and show no real café and no invented rating. Apple's list of required sizes names iPhones with Dynamic Island; check in the form which size it asks for.
- [ ] The owner has said yes.

### Google Play
1. **Publishing overview:** switch on **Managed publishing**, so that an approved app waits for us. If it is not offered for a first release, send Android last and expect it to go live once approved.
2. **Production**, **Create new release**, add the tested build, write the release notes, choose the countries.
3. Clear every error, then send for review.

### App Store
1. On the version page choose the build, and fill in App Review Information: sign-in, notes, contact.
2. Under **App Store Version Release** choose **Manually release this version**.
3. **Add for Review**, then submit.

### If it is refused
1. Read which rule it names. [STORE-LISTINGS.md](STORE-LISTINGS.md) 6 lists the likely ones with our answers.
2. If the reviewer misunderstood, reply in the console, politely, with steps or a video. No new build is needed.
3. If they are right, fix it, build again and send again. A wrong text or form needs no new build.
4. Record the rule, the answer and the result in the pull request that fixes it.

Never work around a rule or hide a feature from the reviewer. It can close the account.

## 8. Launch day

Do the server's list in [PRODUCTION.md](PRODUCTION.md) 13 first. Then, when both stores say approved:

1. App Store: **Release This Version**. It can take up to 24 hours to appear.
2. Google Play: **Publishing overview**, **Publish changes**.
3. Install both from the public store pages on phones that never had the app. Sign in, open a café, and do one real scan.
4. Test the printed QR code and an invite link on both.
5. Only then announce it.

**The first version cannot be released in stages.** Google allows a staged roll-out only for updates, and Apple describes its phased release for updates too. On launch day everybody in the chosen countries can install it. The ways to limit the first release are the countries, the pilot before it, and not announcing it until step 3 has passed.

**First week:** look every day at Sentry, Play Console's **Android vitals**, crashes in App Store Connect, store reviews and the support email.

## 9. Updates

The store app takes no over-the-air updates: every change is a new build and a review.

1. Raise `version`: the last number for fixes (`1.0.1`), the middle one for features (`1.1.0`).
2. Change the listing, privacy answers and reviewer notes if the app now does or collects something else.
3. Build (stage 4), test on Play's internal track and TestFlight (stage 5), send (stage 7). The 14-day test is not repeated.
4. Release in stages:
   - **Google Play:** start at about 10%, look for a day, raise it by hand. It does not rise by itself.
   - **App Store:** switch on **Phased Release**: 1, 2, 5, 10, 20, 50 and 100% over 7 days.

Server changes must keep working with the version people still have. The oldest accepted version is one row the team sets by hand (`supabase/README.md`). Raise it only when the new version is available to everyone in both stores.

### When a release is bad

| Store | Stop it | Then |
|---|---|---|
| Google Play | **Manage roll-out**, **Halt** | People who have it keep it. Send a fixed build with a higher number |
| App Store | **Pause Phased Release** (30 days in all) | The same. For a serious bug ask Apple for an **expedited review**, with the steps that show the bug |

Neither store puts an older version back on a phone.

## 10. Regular dates

| When | What |
|---|---|
| Every 5 months | Renew Apple's sign-in secret |
| Every 90 days during the pilot | New TestFlight build |
| Every year | Pay Apple (US$99), or the app leaves the App Store |
| Every summer | Google's new target Android version; Apple's new Xcode requirement comes in spring |
| Any change to data collected | Privacy page, Play Data safety, Apple App Privacy |

## Decisions the owner still has to make

1. Countries: Pakistan only (suggested), or more.
2. Apple account as an individual or a company, after the lawyer's answer.
3. Store category ([STORE-LISTINGS.md](STORE-LISTINGS.md) 7).
4. Which launch changes must be in the first submitted version. Those not built before the closed test starts can be added in builds during it.

## Sources (read 29 Dec 2026)

- Google: [testing rule](https://support.google.com/googleplay/android-developer/answer/14151465), [releases](https://support.google.com/googleplay/android-developer/answer/9859348), [staged roll-outs](https://support.google.com/googleplay/android-developer/answer/6346149), [target Android version](https://developer.android.com/google/play/requirements/target-sdk), [app signing](https://support.google.com/googleplay/android-developer/answer/9842756), [publishing](https://support.google.com/googleplay/android-developer/answer/9859751)
- Apple: [requirements](https://developer.apple.com/news/upcoming-requirements/), [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/), [screenshots](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), [phased release](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/), [App Review](https://developer.apple.com/distribute/app-review/), [trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/), [release options](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/)
- Expo: [Android submit](https://docs.expo.dev/submit/android/), [iOS submit](https://docs.expo.dev/submit/ios/), [eas.json](https://docs.expo.dev/eas/json/), [versions](https://docs.expo.dev/build-reference/app-versions/), [SDK 58](https://docs.expo.dev/versions/v58.0.0/)

Button names in the consoles change. Where one is not as written here, follow the console and correct this page.
