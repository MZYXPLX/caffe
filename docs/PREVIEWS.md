# Preview updates

The owner's phones have the **preview build**, Commotion staging (`app.thecommotion.staging`, on Android and iPhone). Workers send new screens to it over the air with EAS Update (D52): no computer and no reinstall, unless native code changes.

Until Dec 2026 the app id was `com.caffeapp.staging`. That app is a separate one to the phone: it gets no more updates, and both answer the app's own links, so delete it once the new one is installed.

There is **one preview channel** for both platforms, so the newest update wins. Publishing replaces what was on the phones, including another branch's screens. Before publishing, merge the latest `main` into your branch, and publish only when the PM asks (one worker at a time, D46).

## Publish an update

Once per machine or worktree:

```sh
cd app
npm ci
npx -y eas-cli whoami     # must print an account on the @mzyxplx/caffe project
```

If `whoami` says you are not logged in, stop and tell the PM. The owner logs in with `npx -y eas-cli login`. Never ask for or paste a token.

Then commit your work, and from `app/`:

```sh
npm run publish:preview -- "step 2: code countdown"
```

The message is your branch and the step, for example `s2-staff: step 2: code countdown`. The script (`app/scripts/publish-preview.mjs`):

1. stops if `app/` has uncommitted changes;
2. sets `APP_ENV=staging`, as the preview build does;
3. for each platform that has a preview build, stops if the latest one cannot run this code (see "When a new build is needed"). A platform with no preview build yet is left out and named;
4. runs `eas update --channel preview --environment preview` for those platforms, both at once when both have a build. The Supabase URL and key come from the EAS `preview` environment; local `.env` files are ignored.

Do not run `eas update --channel preview` by hand: without `APP_ENV=staging` it publishes a dev configuration that the phone never receives.

To check without publishing, on a branch in any state:

```sh
npm run publish:preview -- --check
```

## Check that it reached the phone

On the phone:

1. Open Commotion staging, or bring it back to the front. Once the update has downloaded, a bar at the bottom says "An update is ready". Tap **Restart**. (Closing the app fully and opening it again also applies a downloaded update.)
2. Tap the small **Preview** link at the very bottom of Home. The preview page's status lines, at its top, read like this:

   ```
   staging · server reachable
   s2-staff: step 2: code countdown · 14 Dec, 3:05 pm
   ```

   The first line must be the same as before the update. The second names the running update and when it was published. "Built-in code" means no update is running.

From a computer, in `app/`:

```sh
npx -y eas-cli update:list --branch preview          # what has been published
npx -y eas-cli update:insights <update group id>     # launches and crashes
```

## On an iPhone, with Expo Go

Until there is a paid Apple account, no iPhone build of ours exists. Expo Go is Expo's free app from the App Store; it opens Commotion's own code. It is for testing only.

1. Install **Expo Go** from the App Store.
2. Open it, tap the round picture at the top right and log in with the project's Expo account.
3. Open the link you were sent: point the iPhone's camera at its square code, or paste the link in Safari's address bar and go. Tap **Open**. No computer has to be on.
4. Wait for the first opening, up to a minute. Commotion starts with invented people.
5. For real places and your own account: **Home**, the small **Preview** at the very bottom, **Real data**. "Sample data" then shows at the top.
6. Tap **Sign in**, **Continue with Google**, and **Continue** when the iPhone asks about supabase.co. Next time Commotion is in Expo Go's own list; opening it there takes the newest version.

If it does not work:

- **"HTTP response error 403" and "is not viewable in Expo Go":** Expo Go is not logged in. Log in with the project's Expo account (step 2), then tap **Try again**.
- **After Google, Safari says that it can't find the server:** the way back into the app is missing in the test project, so Supabase sends people to thecommotion.app, which does not exist yet. Close that page: the app is as it was, and goes on without an account. Then add the address (the last lines of this part) and sign in again.

What differs from the real app:

- **Icon and name:** the phone shows Expo Go's, and so do its questions about the camera or your place.
- **A round blue button** with a gear lies over the top right corner. It is Expo Go's, not ours: drag it down the side, and it stays there.
- **Links:** an invitation or a friend's link does not open the app here.
- **Notifications:** none come. Settings says so.
- **The verification video:** cannot be recorded. The step says so.
- **Signing in with Google:** a web page instead of the phone's own sheet. Apple's button says that it is not set up.
- **Speed:** the first opening is slower, and so may be the rest. Judge smoothness in a real build.

**To send it a new version** (PM): commit, then `node scripts/publish-expo-go.mjs "what is new"` from `app/`. It has a channel of its own, so nothing reaches the installed preview build or production. `--link` prints the link. The link stays the same, and it is private: the test server holds real café names, so never put it in this repository, a pull request or a log. The label `expo-go` on a pull request goes through that branch in Expo Go on GitHub's simulated iPhone; `expo-go-published` opens the published version there, with the link from the secret `EXPO_GO_LINK`.

**One setting on the test project** (added on 31 Dec 2026), in Supabase: **Authentication**, **URL Configuration**, **Redirect URLs**, **Add URL**, `exp://sign-in/return`. Never on production. Remove it when there is an iPhone build.

## When a new build is needed

An update carries only JavaScript and assets. Each build has a **runtime version**, a fingerprint of everything native (`runtimeVersion: { policy: 'fingerprint' }` in `app.config.ts`), and only receives updates with the same one. So an update can never land on a build with different native code; it is simply not delivered. Android and iPhone have different fingerprints, so each platform's build is checked on its own.

The fingerprint changes, and a new build is needed, when you:

- add, remove or upgrade a package with native code (most things `npx expo install` adds), or upgrade the Expo SDK;
- change the app config: name, icons, splash screen, plugins, permissions, app id, `extra` (but not Sentry's address in it, `SENTRY_DSN`) or update settings;
- change `app/eas.json`, `app/.gitignore` or the `scripts` in `app/package.json` (the fingerprint includes all three).

`npm run publish:preview -- --check` tells you which case you are in. What the current build already holds, so that no new build is needed for it, is in `docs/contracts/native.md`.

## Before a build

A person installs each of these builds by hand, so have everything in it first. Without the client ids a staging or production build stops at its first step on the EAS machine. Without `google-services.json` it goes on with a warning in its log, and that build takes no pushes on Android.

| What | Where it goes |
|---|---|
| The Google **web client id** | `GOOGLE_WEB_CLIENT_ID` in `app/app.config.ts` |
| The Google **iPhone client ids**, one for staging and one for prod | `GOOGLE_IOS_CLIENT_IDS` in `app/app.config.ts` |
| Firebase's **`google-services.json`** | on EAS, never in this repo: see below |
| The **app icon and splash** | `app/assets/`. Still Expo's template on 23 Dec 2026 |
| Sentry's address, for **crash reports** | `SENTRY_DSN` in `app/app.config.ts`. **Not needed for a test build:** empty means off, and a preview update can switch it on in the installed app. A production build needs it before the build. No build step needs a Sentry login or secret. The owner's steps are in `docs/contracts/native.md`, "Crash reports" |

To see whether anything is missing, from `app/`:

```sh
EAS_BUILD=true APP_ENV=staging npx expo config --type public
```

It prints the config, or "Not ready to build" with what is missing. The owner's steps for the Google and Firebase values are in `docs/SETUP-KEYS.md`.

**To add `google-services.json`** (once, when the owner has handed it over; one file covers staging and prod). Keep it outside the repo and, from `app/`, logged in to EAS:

```sh
npx -y eas-cli env:create --scope project --environment preview --environment production --name GOOGLE_SERVICES_JSON --type file --visibility sensitive --value <path to the file> --non-interactive
npx -y eas-cli env:list --environment preview      # GOOGLE_SERVICES_JSON must be in the list
```

Add `--force` to replace it later. EAS then gives it to every build by itself. It is left out of the fingerprint, so nobody needs a copy to publish an update, and an update reaches builds with and without it. For a build on your own computer, put a copy at `app/google-services.json`, which git ignores.

## Make a build

With your work committed, from `app/`:

```sh
npx -y eas-cli build --platform android --profile preview --non-interactive
npx -y eas-cli build --platform ios --profile preview --non-interactive      # only after the first iPhone build, below
```

It takes a while, so run it in the background. Send the PM the build page link. The owner opens it on the phone and installs the app; updates published for the older build no longer reach it.

| Profile | Android | iPhone |
|---|---|---|
| `development` | APK with the developer menu | the same, for a registered iPhone |
| `development-simulator` | | for the simulator on a Mac |
| `preview` | APK, takes preview updates | for a registered iPhone, takes preview updates |
| `preview-simulator` | | for the simulator on a Mac |
| `production` | app bundle for Google Play | for the App Store and TestFlight |

GitHub also builds the simulator app for free, without EAS (`.github/workflows/ios-simulator.yml`, see `e2e/README.md`).

### The first Android build with the new id, in order

Only step 8 costs anything. EAS's Free plan includes 15 Android and 15 iPhone builds a month (expo.dev/pricing, read on 23 Dec 2026); what is left shows on expo.dev under the account's **Billing**. Count a build that fails as used.

Make the signing keys first (steps 1 to 3). They do not need the Google client ids, and with their SHA-1 values the owner does everything at Google in one sitting. Run the commands from `app/` on an up to date `main`, after `npm ci`. Steps 2 and 3 ask questions, so they need a real terminal; the PM or the owner can type them.

| | Who | Step | Cost |
|---|---|---|---|
| 1 | PM | `npx -y eas-cli whoami`: must name an account with access to the project | none |
| 2 | PM or owner | `npx -y eas-cli credentials:configure-build --platform android --profile preview`. Answer **yes** to "Generate a new Android Keystore?". If it says "Using Keystore from configuration" instead, the key exists already | none |
| 3 | PM or owner | `npx -y eas-cli credentials --platform android`, choose `preview`: check that it names `app.thecommotion.staging`, and copy **SHA1 Fingerprint**. Do steps 2 and 3 again with `production` for `app.thecommotion` | none |
| 4 | Owner | In one sitting: parts A and B of `docs/SETUP-KEYS.md`, then E1 with the two SHA-1 values. Sends the three client ids and `google-services.json` | none |
| 5 | PM | Put the ids in `GOOGLE_WEB_CLIENT_ID` and `GOOGLE_IOS_CLIENT_IDS` in `app/app.config.ts`; add `google-services.json` with `env:create` ("Before a build") | none |
| 6 | Owner, PM | Put the real **app icon and splash** in `app/assets/`. They are still Expo's template, and native: changing them later takes another build and another install | none |
| 7 | PM | Merge that, then `EAS_BUILD=true APP_ENV=staging npx expo config --type public`: must print the config, not "Not ready to build" | none |
| 8 | PM | `npx -y eas-cli build --platform android --profile preview --non-interactive` | **one Android build** |
| 9 | PM | Read the SHA-1 from the finished APK (the `apksigner` line below): it must be the one from step 3 | none |

The Android build also stops without the staging iPhone client id, because both platforms share one config. **`--non-interactive` does not refuse when there is no key: it makes one without asking** (read in the code of eas-cli 28.5.0). So skipping step 2 breaks nothing, but the SHA-1 then comes only once the build has started.

Until step 8 is done, `publish:preview` refuses code from `main` for Android: the last preview build has the old id and other native code.

Then point `BUILD_ID` and the file name in `e2e/run.mjs` at the new APK, for tap-throughs on the laptop. The ones on GitHub build their own app and need nothing.

**On the owner's phone, once:** open the build page, install the new Commotion staging, sign in again, and delete the old one. The two sit side by side until then, and may both answer the app's links. The old app keeps the last update it got and still opens, but gets no more updates, and stops working wherever the server moves on. Nothing on the account is lost: it lives on the server.

### The first iPhone build

It needs the owner's paid Apple Developer membership. These commands ask questions and need the owner's Apple sign-in with its 6-digit code, so the owner runs them in a real terminal, from `app/`. Nobody else types the Apple password, and it is not stored in this repo.

1. **Register the iPhone:**

   ```sh
   npx -y eas-cli device:create
   ```

   Sign in to Apple when asked, choose **Website**, and open the address it prints on the iPhone. Allow the profile to download, then install it in Settings, General, VPN & Device Management.
2. **Build:**

   ```sh
   npx -y eas-cli build --platform ios --profile preview
   ```

   Answer yes when it offers to log in to Apple, to make a **distribution certificate** and a **provisioning profile**, and to set up **push notifications** (the push key). Choose the iPhone from the list. EAS makes the app id `app.thecommotion.staging` at Apple and switches on Sign in with Apple, push notifications and associated domains by itself, from the app config.
3. **Install:** open the build page on the iPhone and tap **Install**. An iPhone on iOS 16 or later then asks for **Developer Mode**: Settings, Privacy & Security, Developer Mode, on, restart. On a new Apple membership a phone can take a day or more before Apple lets it install.

After that `--non-interactive` builds work without the owner, until a new iPhone is added: register it (step 1), then run step 2 again and choose both phones. The same first run is needed once for `--profile production`, before TestFlight.

### The Android signing certificate's SHA-1

Google asks for it when the owner makes the Android sign-in client (`docs/SETUP-KEYS.md`, E1). It belongs to the signing key EAS keeps for one app id, so the old id's value is of no use. It is typed into Google Cloud only and never goes into the app, so **the build does not have to wait for it**, but Google sign-in on Android fails until it is there.

**Without a build.** Making the key and making a build are separate steps. The commands ask questions, so run them in a real terminal, from `app/`, logged in to EAS:

```sh
npx -y eas-cli credentials:configure-build --platform android --profile preview
```

Answer **yes** to "Generate a new Android Keystore?". That makes the key for `app.thecommotion.staging` and nothing else. Then:

```sh
npx -y eas-cli credentials --platform android
```

Choose `preview`. It prints the key's details, with **SHA1 Fingerprint** among them. Leave with Ctrl+C. The same page is on expo.dev: the project, **Credentials**, Android, `app.thecommotion.staging`.

**From a finished build,** with no questions, on the machine with the emulator tools:

```sh
C:/Android/jdk-17/bin/java -jar C:/Android/Sdk/build-tools/35.0.0/lib/apksigner.jar verify --print-certs <the apk>
```

For the store version do the same with `--profile production`, and add a second value: Google Play signs the app again with its own key, shown in the Play Console under App integrity once the first build is uploaded.

## Undo a bad update

Either publish an earlier good update again, or go back to the code in the build. From `app/`, with the group id from `update:list` and the runtime version from `npm run publish:preview -- --check` ("latest preview build"; one for each platform):

```sh
npx -y eas-cli update:republish --group <group id> --destination-channel preview --message "back to <step>" --non-interactive
npx -y eas-cli update:roll-back-to-embedded --channel preview --runtime-version <runtime version> --message "back to built-in code" --non-interactive
```

The phone picks this up like any other update.

## What the app does

Only in dev and staging builds: it looks for an update at launch and each time it comes back to the front, and shows the Restart bar once one has downloaded. A production build has updates switched off, and the `production` build profile has no channel.
