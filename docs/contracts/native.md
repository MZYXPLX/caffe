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

Drawing a QR code needs nothing new: `src/components/ui/QrCode.tsx` does it. Scanning one stays with `expo-camera`, as in staff mode.

`app/testing/nativeParts.tsx` calls each of these once inside the built app. The iPhone simulator check runs it (`e2e/README.md`).

## Ids and links

- App ids on both platforms: `app.thecommotion` (prod), `app.thecommotion.staging`, `app.thecommotion.dev`. The app's own link scheme is still `caffe://`.
- Web links on `https://thecommotion.app` that open the app. These five and no others; a new path needs a new build:

  | Path | What it is |
  |---|---|
  | `/c/<code>` | a one-time card |
  | `/f/<code>` | a friend code |
  | `/i/<code>` | a community's invite |
  | `/l/<code>` | a one-time team link |
  | `/go/...` | spare, for later kinds |

- `/get` and every other path stay with the website. The build only claims the paths: each one needs its route in `src/app/`, made by the job that owns it. On this branch `src/app/c/[code].tsx` still opens a community; the sign-in job moves it to `/i/`.
- They work once the site serves two files over HTTPS, with no redirect:
  - `/.well-known/apple-app-site-association` (JSON, no file ending): `{"applinks":{"details":[{"appIDs":["<team id>.app.thecommotion","<team id>.app.thecommotion.staging"],"components":[{"/":"/c/*"},{"/":"/f/*"},{"/":"/i/*"},{"/":"/l/*"},{"/":"/go/*"}]}]}}`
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
- Watching the video back in the app is not included (`expo-video` is left out).

## Chat

- `<Chat messages onSend user />`. The model has replies, reactions, sent, received and pending states, typing and a photo viewer; storing and sending all of it is ours. Photos come from `expo-image-picker`.
- Voice and video messages, stickers and location need packages that are not in the build. Leave them switched off.
- Wrap the app in `KeyboardProvider` from `react-native-keyboard-controller` where the chat needs it.
- **Why not `react-native-gifted-chat`:** this one is its former maintainer's continuation, and its own example app runs on the same Expo and React Native versions as ours.

## Permission sentences (iPhone)

| Asked for | Sentence |
|---|---|
| Camera | Commotion uses the camera to scan codes, take your profile photo and record your verification video. |
| Photos | Commotion opens your photos so you can choose one, for example for your profile or a chat. |
| Location, only while open | Commotion uses your location while the app is open to show the nearest cafés first. |

No microphone, no Face ID, no tracking, no location in the background. A new permission needs a new build.
