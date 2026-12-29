# Findings from the owner's audit

What the owner finds while trying the app on their phone. This page only notes them: since 29 Dec 2026 the three below are piece 1 of `LAUNCH-FLOWS.md`. Newest number last. No personal data goes in it, because the repository is public.

| No. | Found | Where | What happens | State |
|---|---|---|---|---|
| 1 | 26 Dec 2026, the owner | Verification, sending the video | The app keeps crashing | Noted, cause not looked for |
| 2 | 25 Dec 2026, the PM | "Know when a reward is ready" (18.3) | On the small test phone (360 by 640) the main button is partly cut off at the bottom | Noted, cause not looked for |
| 3 | 26 Dec 2026, the owner | Counter phone, "Turn off counter mode" | No way out of counter mode on the phone itself: an owner with one phone is stuck | Noted; the owner decides how it should work |

## 1. The app crashes while the verification video is being sent

- **The owner's words:** it "keeps crashing during verification video" submission.
- **App:** Commotion staging, Android, build `6bde56e1`, signed in with Google on `caffe-dev`.
- **What the server shows, read on 26 Dec 2026 at about 5:48 am:**
  - Five attempts were started and none was sent: three on 25 Dec between 7:15 and 7:17 am, two on 26 Dec between 5:46 and 5:48 am.
  - The first three were made before the update with the design changes (25 Dec, 3:37 pm), the last two after it.
  - No video or picture was in storage for the latest attempt, a minute or two after it started. Files of attempts that ran out are deleted by themselves, so nothing can be said about the others.
- **Not known yet:** the exact moment (recording, the end of the recording, or the upload), whether the app closes or shows an error screen, and the phone's model.
- **Where to look first** (29 Dec 2026, from reading the code; nothing was run, so this is a suspicion):
  - The server's try begins at the tap that starts the filming (`record` in `VideoStep.tsx`), before anything is filmed. So "five started, none sent" does not say that sending had begun.
  - Sending gives the picture first and the video second (`lib/verify/send.ts`), and no picture was in storage. So the app probably stops before sending or in its first moment: while filming, when the filming ends, when the video is shown back, or as the picture goes.
  - Only a real phone uses the real camera: `react-native-vision-camera` with its face detector (`camera/PhoneCamera.tsx`, `camera/faceOutput.android.ts`). The flows and tests use `SimulatedCamera`, so they cannot find this. Filming and reading faces at the same time is the first suspect.
  - Crash reports are off. A cable and `adb logcat`, or a build with crash reports, shows the line. If the fault is in the native part, an update cannot fix it and a new build is needed.
- **Way around it, for the owner only:** their account was marked as verified by hand on the test database on 26 Dec 2026, so that they can go on with events and hangouts. It has no video and no profile picture. The five attempts were kept as evidence.
- **Until this is fixed,** treat verification as not working on a real phone: the owner's is the only one that has tried. Nobody else can get into an event or a hangout without it.

## 3. An owner with one phone cannot get out of counter mode

- **The owner's words:** the app "is not getting out of counter mode", and there is no button for it.
- **What happened:** the owner made a code in Manage café and used it on the same phone at 6:23 am. Setting up signs the person out, and the only way to turn it off is Manage café on an owner's own phone. With one phone there is no way back.
- **It works as drawn:** the screen says "Only an owner can turn it off, on their own phone", and offers only "Keep counter mode". So it needs a decision, not only a fix: a way out on the phone itself for an owner (their PIN, for example), a warning before a phone somebody is signed in on becomes the counter, or both.
- **Way around it:** the counter phone was turned off on the test database at 6:26 am with `revoke_counter_device`.
