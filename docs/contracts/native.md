# Contract: what the app's native build holds

The parts of the app that cannot arrive in a preview update: packages with native code, permissions, ids and links. They are in one build so the owner installs once. If a job needs something that is not listed here, say so before the build is made (`docs/PREVIEWS.md`, "When a new build is needed"). Nothing here has a screen yet.

Every package below runs on React Native's new architecture, which is the only one this version has, and is free to use commercially.

| For | Package | Version | Licence |
|---|---|---|---|
| Sign in with Google | `react-native-nitro-google-signin` | 2.3.1 | MIT |
| Sign in with Apple on iPhone | `expo-apple-authentication` | 58.0.3 | MIT |
| Sign in with Apple on Android (a web page) | `expo-web-browser` | 58.1.0 | MIT |
| Secure random values and hashes for sign-in | `expo-crypto` | 58.0.9 | MIT |
| Pushes | `expo-notifications` (was there) | 58.1.12 | MIT |
| Recording the verification video | `react-native-vision-camera` | 5.2.5 | MIT |
| Head turn on Android | `react-native-vision-camera-face-detector` | 2.1.0 | MIT, with Google's ML Kit inside |
| Needed by the camera and Google sign-in | `react-native-nitro-modules`, `react-native-nitro-image` | 0.37.2, 0.15.2 | MIT |
| Chat screen (no native code of its own) | `@kesha-antonov/react-native-chat` | 7.5.2 | MIT |
| Chat keyboard | `react-native-keyboard-controller` | 1.22.7 | MIT |
| Copying a message or a payment number | `expo-clipboard` | 58.0.4 | MIT |
| Reading, uploading and deleting files | `expo-file-system` (was there inside `expo`) | 58 | MIT |
| Pictures kept by their path, in memory only where they show a person | `expo-image` | 58.0.19 | MIT, with Glide inside on Android (BSD and Apache 2.0) and SDWebImage on iPhone (MIT) |
| Crash reports, switched off | `@sentry/react-native` | 8.40.2 | MIT |

Drawing a QR code needs nothing new: `src/components/ui/QrCode.tsx` does it. Scanning one stays with `expo-camera`, as in staff mode.

`app/testing/nativeParts.tsx` calls each of these once inside the built app. The iPhone simulator check runs it (`e2e/README.md`).

## Ids and links

- App ids on both platforms: `app.thecommotion` (prod), `app.thecommotion.staging`, `app.thecommotion.dev`. The app's own link scheme is still `caffe://`.
- Web links on `https://thecommotion.app` that open the app. These four and no others; a new path needs a new build:

  | Path | What it is |
  |---|---|
  | `/f/<code>` | a friend code |
  | `/i/<code>` | a community's invite |
  | `/l/<code>` | a one-time team link |
  | `/go/...` | spare, for later kinds |

- `/get` and every other path stay with the website. The build only claims the paths: each one needs its route in `src/app/`, made by the job that owns it. Builds made before 26 Dec 2026 also claim `/c/`, once for one-time cards; such a link opens Home.
- They work once the site serves two files over HTTPS, with no redirect:
  - `/.well-known/apple-app-site-association` (JSON, no file ending): `{"applinks":{"details":[{"appIDs":["<team id>.app.thecommotion","<team id>.app.thecommotion.staging"],"components":[{"/":"/f/*"},{"/":"/i/*"},{"/":"/l/*"},{"/":"/go/*"}]}]}}`
  - `/.well-known/assetlinks.json`: one entry for each Android id, with the SHA-256 of its signing certificate (`docs/PREVIEWS.md` shows where to read it; it is printed beside the SHA-1).

## Sign-in

- **Google:** `GoogleOneTapSignIn.configure({ webClientId, iosClientId, nonce })`, then `presentExplicitSignIn()` for a button. The answer's `type` is `success`, `cancelled` or `noSavedCredentialFound`, and `data.idToken` goes to Supabase's `signInWithIdToken({ provider: 'google', token, nonce })`. Both client ids are in `Constants.expoConfig.extra.google` as `webClientId` and `iosClientId`.
- **The nonce** is a one-time value that ties the answer to this sign-in. The package takes its SHA-256 as hex, Supabase takes the value itself. The package puts one in even when none is given, so Supabase refuses the sign-in unless the app sends its own or "Skip nonce checks" is on. Send your own (`expo-crypto`), and that setting can stay off.
- **Why not the better known `@react-native-google-signin/google-signin`:** its free version uses Google's old Android sign-in, which Google removed from its library in version 22 (25 Aug 2026).
- **Apple on iPhone:** `AppleAuthentication.signInAsync({ requestedScopes, nonce })`, then `signInWithIdToken({ provider: 'apple', token: identityToken, nonce })`. Apple gives the name only the first time. Use Apple's own button component or its drawing rules.
- **Apple on Android:** `supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: 'caffe://...', skipBrowserRedirect: true } })`, open the address with `WebBrowser.openAuthSessionAsync(url, redirectTo)`, then exchange the code. Supabase makes a weak one-time secret for this unless the app has a secure random source. React Native has none, so set `globalThis.crypto` from `expo-crypto` (`getRandomValues` and `digest`) before the Supabase client is made.

## Pushes

- Both platforms are set for remote notifications. Android needs `google-services.json` in the build (`docs/PREVIEWS.md`), and both need their key at Expo (`docs/SETUP-KEYS.md`). Without the file, asking for a push token on Android fails; everything else works.
- On Android the icon is the app's cup in white (`assets/notification-icon.png`) on the action colour, and a push that names no channel goes to `events`. The app has to make that channel itself (`docs/contracts/pushes.md`).
- `Notifications.getExpoPushTokenAsync({ projectId })` after the permission is given. An iPhone shows its question once only, and has no sentence of ours in it: explain first on our own screen.
- Pushes that wake the app without showing anything are not switched on for iPhone.

## Verification video

- `react-native-vision-camera` records and reads the head's turn at the same time, as two outputs of one camera: `<Camera device={front} isActive outputs={[video, face]} />`.
- **Recording:** `useVideoOutput({ enableAudio: false, targetResolution: CommonResolutions.HD_16_9 })`, then `createRecorder({ maxDuration })`. It gives a file path. Delete the file after the upload (`expo-file-system`). No sound: the app has no microphone permission on either platform, and turning sound on would crash an iPhone.
- **Head turn on iPhone:** the camera itself reports it. `useObjectOutput({ types: ['face'], onObjectsScanned })`; a face has `hasYawAngle` and `yawAngle` in degrees. Apple's angles may come in coarse steps (45 degrees, with 315 for -45); this is not measured yet. So ask for a clear turn, and count anything past about 30 degrees.
- **Head turn on Android:** `useFaceDetectorOutput({ performanceMode: 'fast', onFacesDetected, onError })`; a face has `yawAngle` in degrees, continuous. The model is inside the app and works offline.
- **Import the detector only from a file ending in `.android.ts` or `.android.tsx`.** On iPhone it is not in the app and the import throws. This is on purpose: Google's iPhone version cannot run on the simulator and would add several megabytes.
- Which way is positive can differ between the platforms, and the front camera's picture is mirrored. Check left and right on a real phone of each kind before trusting them.
- **Not proven yet:** no simulator or CI machine has a camera, so recording and detecting together is what both packages are built for, not something we have seen. Try it first on the owner's two phones. If a weak Android phone cannot do both, record while asking for the turns on a timer, and let the reviewer judge: the reviewer decides anyway.
- Do not use `expo-camera` and this camera on screen at the same time.
- Playing the video back in the app is not included (`expo-video` is left out). Do not use Skia's `useVideo` or `Skia.Video` on Android: the app is made for Android 24 and up, Skia's player needs 26, and asking for it closes the app (`docs/AUDIT-FINDINGS.md`, finding 1). Android shows one picture out of the video, which React Native's own `Image` reads from the file.

## Chat

- `<Chat messages onSend user />`. The model has replies, reactions, sent, received and pending states, typing and a photo viewer; storing and sending all of it is ours. Photos come from `expo-image-picker`.
- Voice and video messages, stickers and location need packages that are not in the build. Leave them switched off.
- Wrap the app in `KeyboardProvider` from `react-native-keyboard-controller` where the chat needs it.
- **Why not `react-native-gifted-chat`:** this one is its former maintainer's continuation, and its own example app runs on the same Expo and React Native versions as ours.

## Pictures from a link

Use `Picture` (`app/src/components/ui/Picture.tsx`) for every picture from our storage, with `face` for a circle, never React Native's `Image`: that one goes by the address, so each new link downloads the file again, and it writes every picture to the phone.

- **By file, not by link.** A file is its bucket and path. A replaced picture always gets a new path, so it shows at once. Never write a new picture over an old path.
- **People and payment screenshots: only in memory.** Gone when the app closes, and emptied at sign-out, after a block and after hiding somebody (`clearPictures`). A community's photos and mark (`community-pictures`) also stay on the phone. A new bucket counts as people until it is added to `ON_PHONE` in `app/src/lib/pictures.ts`.
- **Android's memory does not go by `cacheKey`.** In `expo-image` 58.0.19 the key only names the file on disk; memory goes by the address and the size a picture is unpacked at. So `lib/pictures.ts` keeps one address for each file while it works, and `Picture` unpacks at fixed sizes: round ones at 48 (72 where one is drawn larger), the rest as wide as the phone. That memory is small, two screens' worth of pixels, and half of it goes when the app is in the background: what no longer fits is downloaded again. Look at this again after an update of the package.
- **Circles load the small copy** of a profile picture, about a tenth of the size: answers give its path (`verification.md`, "The small copy"). `Picture` without `face` shows it at once and puts the full one over it.
- **A link that has run out** does no harm while the picture is in memory. When it is not, `Picture` tries the newest link, then asks for one, and then shows what stands in its place.
- **What older versions left** (Android: `image_cache` in the app's cache folder; iPhone: `fsCachedData` in the system's cache for the app) goes once, at the first start of this version (`app/src/lib/oldPictures.ts`).

## Crash reports

Sentry (D21) is in the app and **switched off**. There is no account yet.

- **The switch** is `SENTRY_DSN` in `app/app.config.ts`, the address of the Sentry project. While it is empty Sentry's code is not even loaded, and nothing is sent. It is left out of the fingerprint, so filling it in and publishing a preview update switches the reports on in the installed test app, with no new build. A production build takes no updates, so there it must be filled in before the build.
- **Always off,** also with an address: development builds, the web, tests, and the tap-through flows (they have no real server).
- **What is sent** (`app/src/lib/crashReports.ts`): crashes and errors. No visits, no speed, no pictures or recording of the screen, no logs, no taps and no requests.
- **What a report says** (`app/src/lib/crashStrip.ts`): the kind of error, its message, where in our code, the last 20 screens by the name of their file (`communities/[id]`), the app's version and update, and the phone's model and system. A report is made again from these parts only, so anything Sentry adds later stays out. Codes, queries, quoted text, email addresses and long numbers are taken out of messages. A job never has to clean anything itself, but do not put what a person wrote into an `Error`.
- **Crashes of the phone's own code** are sent by Sentry's Android and iPhone parts, which cannot run our cleaning. They get no notes from us but the screen and the update. A crash whose message has an address, a query, an email address or a long code in it is left out. They do carry a random number for the installation, the phone's language and its time zone; the rule in step 3 below removes those at Sentry.
- `reportError(error)` sends an error the app caught itself.
- **Why this version:** Expo's list for SDK 58 still names 8.28.1, which Sentry tested on Expo 57. Sentry's own notes add Expo Router 58 in 8.33.0 and React Native 0.88 in 8.35.0 and 8.37.0, and the example app of 8.40.2 runs on Expo 58 and React Native 0.88. `expo.install.exclude` in `app/package.json` keeps `npx expo install --fix` from putting the older one back.
- **Sentry's config plugin and Metro plugin are left out on purpose.** All they do is send source maps, which needs an account: with the plugin and no account, a release build stops. Without them no build step knows of Sentry.

**To switch it on.** The owner:

1. Go to `sentry.io` and sign up, on the free plan. Under **Data Storage Location** choose **European Union (EU)**: it cannot be changed later.
2. Make a project, choose **React Native**, and name it `commotion`. Skip the set-up steps it shows.
3. In the organisation's settings open **Security & Privacy**. Switch on **Require Data Scrubber**, **Require Using Default Scrubbers** and **Prevent Storing of IP Addresses**. Then under **Advanced Data Scrubbing** choose **Add Rule**: method **Remove**, data type **Anything**, and as source, in one line:
   `$user.* || $user.geo.* || contexts.device.id || contexts.device.timezone || contexts.device.locale || contexts.culture.*`
   (Without it Sentry still works out the country and city from the internet address before it drops the address.)
4. In the project's settings open **Client Keys (DSN)**, copy the address that starts with `https://` and send it to the PM. It is a public label, as the Google client ids are. Sentry's **auth tokens** are secrets: make none, and send none.

Then the PM:

1. Puts it in `SENTRY_DSN` in `app/app.config.ts` and publishes a preview update. Then looks at the first report in Sentry, an invented error, to see that nothing personal is in it.
2. Changes the store answers in `docs/STORE-LISTINGS.md` (crash logs are then collected, not linked to a person) and names Sentry in the privacy page, before a store build.
3. Later, for stack traces that name our files: Sentry's Metro plugin and an upload after each update. Neither needs a new build of the test app.

Not counted: the share of visits without a crash, which Phase 1 is measured by (99.5%). Sentry can count it with `enableAutoSessionTracking`, one line that an update can carry. That sends a note for every visit, so it is the owner's choice.

## Permissions on Android

Read from the staging release build the flows made on 23 Dec 2026, and what `blockedPermissions` in `app/app.config.ts` takes away. For the stores' forms:

| Permission | Asked in the app | Needed by |
|---|---|---|
| `CAMERA` | yes | Scanning codes, taking a photo, the verification video |
| `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION` | yes, only while open | Nearest cafés first, and Check in within 150 m |
| `POST_NOTIFICATIONS` | yes | Pushes |
| `INTERNET`, `ACCESS_NETWORK_STATE` | no | The server; saying when the phone is offline |
| `VIBRATE` | no | Haptics and pushes |
| `WAKE_LOCK`, `com.google.android.c2dm.permission.RECEIVE` | no | Firebase, to receive a push |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | no | Opening the invite's community after an install from Google Play |
| The launchers' badge permissions (Samsung, Huawei, Oppo, Sony, HTC and others, 16 in all) | no | The number on the app's icon |
| `<app id>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | no | Android's own library, for messages inside the app |

Taken away: storage and media (the photo picker needs none, nor does `expo-image`, which asks for storage too), `RECORD_AUDIO` (the video has no sound), `WRITE_SETTINGS`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `ACCESS_WIFI_STATE`, `RECEIVE_BOOT_COMPLETED`, and `SYSTEM_ALERT_WINDOW`, which only a development build keeps for the developer menu. A reminder the phone sets by itself would need `RECEIVE_BOOT_COMPLETED` back, and so a new build; ours come from the server.

## Android's memory checker is off

`app/plugins/without-gwp-asan.js` sets `android:gwpAsanMode="never"`. From Android 14 on, the phone switches the checker (GWP-ASan) on by itself in about 1 of 128 starts, and it can crash while Hermes compiles JavaScript: `SIGSEGV` on the main thread, `android_unsafe_frame_pointer_chase` at the top and `hoost_make_fcontext` at the bottom. It is a fault between the checker and Hermes ([meta/hermes 2225](https://github.com/meta/hermes/issues/2225)), not in our code, and no release of React Native has the fix on 24 Dec 2026. Every report of it is from an Intel or AMD processor, so from emulators such as ours; none is from a phone. Taking the plugin out needs a new build.

## Phones with a 32-bit system

Many cheap Android phones run a 32-bit system (`armeabi-v7a`). The store build holds everything they need, so the store does not have to leave them out. Read on 24 Dec 2026 from the packages themselves, in the versions we use:

- **Ready-made parts that hold `armeabi-v7a`:** React Native 0.88.2, Hermes, Skia, ML Kit's face detection (16.1.7) and barcode scanning (17.3.0), CameraX's core, Fresco, the AVIF and GIF readers that `expo-image` brings, Sentry's native part, fbjni, and the unpacker of preview updates (zstd).
- **Compiled in our own build, for every kind of phone unless told otherwise:** the Nitro modules, the camera and its face check, Google sign-in, Reanimated and Worklets, Gesture Handler, Screens, the keyboard controller, safe areas and Expo's modules. None of them has code for 64-bit only.
- **What decides it:** `ORG_GRADLE_PROJECT_reactNativeArchitectures` in `app/eas.json`. The production profile leaves it out, so the build has all four kinds, and the store sends each phone only its own. The development and preview profiles set `arm64-v8a`, so **a test app does not install on a 32-bit phone**. That is on purpose: it makes them smaller and quicker to build.
- **Not proven:** nobody has opened the app on a 32-bit phone. Before launch, install the store's internal test version on one, and try the map, a scan and the verification video.
- `adb shell getprop ro.product.cpu.abi` says which kind a phone is. So does the "Install" button of the test app, by failing.

## Permission sentences (iPhone)

| Asked for | Sentence |
|---|---|
| Camera | Commotion uses the camera to scan codes, take photos for your profile or a chat, and record your verification video. |
| Photos | Commotion opens your photos so you can choose one for your profile, a community, a chat or proof of a payment. |
| Location, only while open | Commotion uses your location while the app is open to show the nearest cafés first and to offer check-in when you are at a café. |

No microphone, no Face ID, no tracking, no location in the background, no local network (the developer menu's sentence for that is taken out of every build but a development one). Choosing a photo asks nothing: Apple wants the sentence because the picker's code is in the app. The privacy manifest covers what Sentry uses (`UserDefaults`, file times, time since start). A new permission needs a new build.
