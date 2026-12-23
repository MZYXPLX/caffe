# The tap-through (D102)

Sixteen flows run on a headless Android emulator, tapped by [Maestro](https://maestro.dev). A helper runs them after every job and reads a failure only when there is one. Smoothness, haptics, camera scanning and real codes are not tested here: the owner judges those on the phone.

## Run it

From the repo root, with a real `app/node_modules` (`npm ci` in `app/`):

```sh
node e2e/run.mjs              # all flows
node e2e/run.mjs 04 redeem    # the flows whose file names contain these
node e2e/run.mjs --keep       # leave the emulator running afterwards
node e2e/run.mjs --watch      # also open a view-only window on the emulator (scrcpy)
node e2e/run.mjs --fresh      # build the APK again and install it again, though nothing changed
```

A linked `app/node_modules` (a junction or a symbolic link) is refused: linked checkouts share the bundler's cache (`%TEMP%\metro-cache`), and one can then be built with another's screens. In a worktree, copy the folder instead:

```sh
cmd /c rmdir "<this checkout>\app\node_modules"   # only if it is a link: removes the link, not the folder behind it
robocopy "<other checkout>\app\node_modules" "<this checkout>\app\node_modules" /E /MT:16 /NFL /NDL /NJH /NJS /NP   # PowerShell or cmd; exit codes below 8 are success
```

It prints which commit it is testing, a hash of the bundle and how many of its modules are this checkout's `app/src` (it stops if any is another's), one line per flow (pass or fail, seconds, the failing step) and exits 1 on a failure. A full run takes about 25 to 30 minutes, so run it in the background.

If the emulator does not come up within 90 seconds of starting from the snapshot, the run stops it (with its qemu process), renames the snapshot's folder to `e2e-aside-<date-time>` (never deletes it), says so, and starts once more cold, with a five-minute limit; the app is then installed again, which saves a new snapshot. A run that gives up stops the emulator it started, and no other.

`node e2e/small-screens.mjs --one` looks at the first version's screens at 360 wide with the largest text (`--font 1` for normal text), on an emulator left up with `--keep`: it opens the preview page's boards, scrolls each to its end and lists text that is cut, squeezed or overlapping and small tap targets.
It points at places only (extra touch room and the simulated banner look like faults), so look at its pictures in `e2e/.out/small/`; a full pass takes about an hour, single boards (`node e2e/small-screens.mjs 8.5 9.`) seconds each, and a stopped run needs `adb shell settings put system font_scale 1.0`.

On the preview page, find things with `common/preview-find.yaml` (words) or `common/preview-find-id.yaml` (testID). A second look from the top of the page, or a step that only warned, is printed under the flow's line even when the flow passes.

## What the app under test is

The **preview build's APK with this checkout's JavaScript put inside it**, on an emulator with **no network** (airplane mode). So:

- **To test a branch that is not merged:** check it out, `npm ci` in `app/` (or copy `node_modules` as above), run. Nothing is published, and the owner's phone is not touched.
- Uncommitted changes in `app/` are included, and the first line says so.
- It never takes a preview update and never reaches a server: the Supabase address in the test bundle is one that nothing answers. The app runs on the invented world with simulated services.
- Every flow starts by clearing the app's data, so it begins from the same world (Ayesha signed in, at Grove Coffee, 5 pm) and depends on no other flow.
- A new picture or font file added by a branch is **not** put in the APK: it needs a new build before the flows can show it.

## When a new build is needed

The run compares the native fingerprint of the checkout with the APK's and stops if they differ (`docs/PREVIEWS.md`, "When a new build is needed"). After a new preview build, change `BUILD_ID` and `BASE_APK` at the top of `run.mjs` and download the APK:

```sh
cd app
npx -y eas-cli build:view <build id> --json   # artifacts.buildUrl is the APK
curl -L -o C:/Android/apk/commotion-preview-<first 8 of the id>.apk "<buildUrl>"
```

## On the iPhone simulator

The same flows, on a GitHub Mac, with no Apple account and no secrets (`.github/workflows/ios-simulator.yml`). It does not run on every push. Start it either way:

- put the label `iphone` on a pull request (`gh pr edit <number> --add-label iphone`); it then runs again after each push to it, and a new push stops the run before it. Another label on the pull request does neither;
- in Actions, **iPhone simulator**, **Run workflow**, choose the branch, and name flows (`01 08`), leave it empty for all, or write `none` for the packages check alone. This way works only once the workflow file is on `main`.

One Mac does all of it, one step after the other: it builds the app or fetches it, puts the commit's JavaScript in, asks every native package whether it is there (`app/testing/nativeParts.tsx`) and then runs the flows. With the native app kept, a run takes about as long as its flows; the build adds about 25 minutes.

- **The native app is kept between runs** as the artifact `iphone-native-xcode<version>-v1-<fingerprint>`, for 30 days, straight after the build. So it is built only when native code changed, a run that is stopped later has still kept it, and a pull request, a branch and `main` all find the same one. It is not in the cache on purpose: the repository's cache is full (10 GB) and drops what was used longest ago.
- **GitHub's Macs can be scarce.** A job that gets no Mac within 15 minutes gives up with "The job was not acquired by Runner of type hosted". Nothing is wrong with the workflow then: start it again with `gh run rerun <run id> --failed`, as often as it takes.
- **Reading it:** the job's log has one line per flow (`PASS` or `FAIL`, the time and the failed step) and the last steps of a failure. The run's page has the same as a table. The artifact `failed-flows` holds the files below for every failed flow, with `app.log` in place of `logcat.txt`; the packages check is the folder `parts`, where each package has a line "<name>: ok", "<name>: waiting" or "<name>: failed, <error>".

On a Mac with Xcode: `node e2e/run-ios.mjs flows <the .app> 01`.

For a flow to work on both phones:

- `back` is Android only. Use `common/back.yaml` (`back.yaml` from inside `common/`), which swipes from the left edge on an iPhone.
- Texts inside something you can tap are hidden on an iPhone when it has its own spoken label. Check the label there: `'4 of 6|Grove Coffee, .*, 4 of 6 punches, .*'` takes either.
- `hideKeyboard` fails on an iPhone's number keys. Use `common/hide-keyboard.yaml`.
- An iPhone keeps its keychain when an app's data is cleared, so a fresh start needs `clearKeychain: true` beside `clearState: true` (`common/start.yaml` has both).

## Reading a failure

`e2e/.out/fail/<flow>/` (ignored by git) holds, for a failed flow only:

| File | What it is |
|---|---|
| `maestro.txt` | Every step. Look for `FAILED` or `Exception`. |
| `screen.txt` | The text and `testID`s on screen at the end. Read this before the picture. |
| `screen.png` | The picture. |
| `logcat.txt` | JavaScript errors and native crashes. |

`e2e/.out/emulator.log` is the emulator's own. If the app is wrong, leave the flow failing and report the bug: do not weaken the check. A flow that has failed four times is left failing and noted for the owner (D106).

## Adding or changing a flow

A flow is a file in `flows/` (`NN-name.yaml`, run in name order). Shared steps are in `flows/common/`: `start.yaml` (fresh world), `preview.yaml` (the preview page: who is on the phone, the counter, the simulated barista) `signed-out.yaml` (nobody on the phone) `counter-shift.yaml` (counter phone, name and PIN) the four `community-*.yaml` steps of `09-communities.yaml` and `delete-throwaway.yaml` of `11-profile.yaml`; those two flows run them once in the whole app and once in the first version. Each job keeps its own flow current.

- Find things by `testID` (`{id: ...}`) or by the words on screen (a regular expression that must match the whole text).
- Wait for something (`extendedWaitUntil`), never for a number of seconds.
- Check what matters (the right card, the punch count before and after), not only that a tap worked.
- On this small phone the keyboard covers a form's bottom button: run `common/hide-keyboard.yaml` before tapping it. Buttons below the fold need `scrollUntilVisible`.
- The simulated barista scans and redeems 2.5 seconds after a code shows. To check the code itself, turn that off on the preview page first (see `03-check-in.yaml` and `05-redeem.yaml`).
- To write a flow, keep the emulator up (`--keep`) and use `C:\Android\maestro\bin\maestro.bat --device emulator-5580 hierarchy --compact`.

## Two things the emulator needs

The preview build holds `arm64-v8a` libraries only (`app/eas.json`), and a PC runs x86_64. Android 14's emulator image translates them, with two gaps that `run.mjs` covers:

1. The app looks for its libraries unpacked, so `device/libs.sh` unpacks them after each install.
2. The translation gets `Math.random` wrong inside the JavaScript engine (it returns numbers like 9.3e24, which once made a sign-in code unreadable), so `device/prelude.js` replaces it in the test bundle. Phones are not affected.

Android 11's image does not work: it crashes on an instruction it cannot translate. Treat a failure that looks like impossible arithmetic as a possible third gap, and check it on a phone before calling it a bug.

## What is installed, and how to remove it

Everything is in `C:\Android` (set `E2E_ANDROID` to use another folder), about 12 GB:

| Folder | What | From |
|---|---|---|
| `jdk-17` | Temurin JDK 17 | adoptium |
| `Sdk` | Command-line tools, platform-tools, emulator, build-tools 35.0.0, Android 14 `google_apis` x86_64 image | Google |
| `maestro` | Maestro CLI 2.14.0 | its GitHub releases |
| `avd` | The virtual phone `commotion` (Small Phone, 360 dp wide, 2 GB of memory) | made here |
| `apk` | The preview build's APK | EAS |
| `scrcpy` | scrcpy 5.1, only for `--watch` | Genymobile's GitHub release |
| `e2e.keystore` | A throwaway key that signs the test APK | made here |

To remove it all, delete `C:\Android`; delete `%USERPROFILE%\.maestro` and `%USERPROFILE%\.android` for their caches (keep `.android` if another Android tool uses it). Nothing was added to `PATH`, the registry or Windows features.

## Set it up again

1. Download the JDK 17 zip (Adoptium), Google's "command line tools only" zip for Windows and `maestro.zip`, check their checksums, and unpack them to `C:\Android\jdk-17`, `C:\Android\Sdk\cmdline-tools\latest` and `C:\Android\maestro`.
2. Put these four lines in a file and install them with `sdkmanager.bat --sdk_root=C:\Android\Sdk --package_file=<file>` (given on the command line, the `;` is lost): `platform-tools`, `emulator`, `build-tools;35.0.0`, `system-images;android-34;google_apis;x86_64`.
3. With `ANDROID_AVD_HOME=C:\Android\avd`, from a `.cmd` file: `avdmanager.bat create avd -n commotion -k "system-images;android-34;google_apis;x86_64" -d small_phone`.
4. In `C:\Android\avd\commotion.avd\config.ini`: `hw.ramSize=2048`, `vm.heapSize=256M`, `disk.dataPartition.size=3G`, `hw.audioInput=no`, `hw.audioOutput=no`, `hw.camera.back=none`, `hw.sdCard=no`, `hw.keyboard=yes`.
5. `emulator -accel-check` must say WHPX is usable. If not, the Windows Hypervisor Platform feature is off: that needs the owner and a restart.
6. Download the APK (above). The first run boots cold and saves a snapshot named `e2e`; later runs start from it.

The emulator takes about 3.7 GB of the laptop's memory while it runs.
