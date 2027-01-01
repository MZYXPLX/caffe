# The tap-through (D102)

Every flow in `e2e/flows` runs on a headless Android emulator, tapped by [Maestro](https://maestro.dev). They run on GitHub (next section), or on the laptop when something has to be watched. A failure is read only when there is one. Smoothness, haptics, camera scanning and real codes are not tested here: the owner judges those on the phone.

## On GitHub

`.github/workflows/android-flows.yml` runs the same script and the same flows on GitHub's machines, up to eight emulators at once, and uses nothing of the laptop's. No Expo account and no secret is involved. It never runs on an ordinary push. Start it either way:

```sh
gh pr edit <number> --add-label flows                       # a pull request, joined with main; again after each push to it
gh workflow run android-flows.yml --ref <branch>            # a branch as it is (see below for an older one)
gh workflow run android-flows.yml --ref <branch> -f flows="04 redeem"                       # some flows
gh workflow run android-flows.yml --ref <branch> -f flows="09 14" -f times=5                 # those, on five machines each: are they steady?
gh workflow run android-flows.yml --ref <branch> -f flows=none -f boards="8.5 9." -f font="1 2"   # small screens only
gh workflow run android-flows.yml --ref <branch> -f flows=none -f motion=all                 # movements only, see "How things move"
```

A branch made before the workflow was merged does not hold the file: merge `main` into it first, then start it. The label also needs that for a branch whose pull request cannot be joined with `main` (a conflict).

A newer run stops the older one of the same branch. The run's page has one table: each flow, passed or failed, its seconds, and what it needed a second look for. Two words stand for a fault of the phone and not of the app, and both are explained under "When the phone is at fault": **Unsteady** and **Silent, then passed**. A check that fails is never tried again. A flow file that no machine ran (a `.yml`, or one in a folder other than `common/`) turns the run red and is named; a run asked for some flows says which it left out. For a failure, download `failed flows N` (`gh run download <run id> -n "failed flows N"`): the files under "Reading a failure". The small-screen check puts its list on the run's page and its pictures in `small screens`.

How it works:

1. **Build the app.** The native part is built with Gradle for the emulator's own processor type and kept in GitHub's cache under the Expo fingerprint and the pictures and fonts in `app/`. An ordinary change only puts new JavaScript in (`run.mjs --build`). A changed native part takes about 16 minutes longer, once.
2. **Prepare the phone.** The emulator, its image, Maestro and the phone as saved after its first start are kept in the cache (`.github/actions/e2e-phone`). Only a run on `main` saves them, as they take 4.5 of the 10 GB. When there is none for a branch, every machine makes its own, about 5 minutes longer. To make them again, for example for a new Maestro, raise the number in `PHONE_KEY`, then run `main` once.
3. **Flows.** Each machine fetches both and runs its share (`run.mjs --apk`). `ci.mjs` shares the flows out by the seconds in its list and takes one machine for about every 330 seconds of flows, at most eight. A new `NN-name.yaml` in `flows/` joins by itself, counted as 150 seconds; the list only needs new times when the machines finish far apart.
4. **Result.** The table. It is red when a flow failed or never ran.

A run on a branch keeps only its native part, for that branch (a pull request's for that pull request). What a run on `main` keeps is for every branch, so after a change of native code or of the phone, run it once on `main`. GitHub drops the caches used longest ago when they pass 10 GB (`gh cache list --sort size_in_bytes`).

Different from the laptop: the app's libraries are for the emulator's processor, so neither gap under "Two things the emulator needs" applies, and the processor draws the screen, as there is no graphics card.

## Run it on the laptop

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
It points at places only (extra touch room and the simulated banner look like faults), so look at its pictures in `e2e/.out/small/`; `--size 390x844/360x780` takes them on the phones the boards are drawn on, the second for large text (on GitHub: write it before the boards); a full pass takes about an hour, single boards (`node e2e/small-screens.mjs 8.5 9.`) seconds each, and a stopped run needs `adb shell settings put system font_scale 1.0`.

The preview page is long and grows with every board, so open only the part a flow needs, by its title: `common/preview-part.yaml` with `PARTS: 'counter-phone'`, or two with a comma (`/preview?part=location,simulated-barista`; the titles are in `app/src/app/preview.tsx`). On the whole page, which the bar under the counter opens, find things with `common/preview-find.yaml`. A second look from the top of the page, or a step that only warned, is printed under the flow's line even when the flow passes.

## What the app under test is

The **preview build's APK with this checkout's JavaScript put inside it**, on an emulator with **no network** (airplane mode). So:

- **To test a branch that is not merged:** check it out, `npm ci` in `app/` (or copy `node_modules` as above), run. Nothing is published, and the owner's phone is not touched.
- Uncommitted changes in `app/` are included, and the first line says so.
- It never takes a preview update and never reaches a server: the Supabase address in the test bundle is one that nothing answers. The app runs on the invented world with simulated services.
- Every flow starts by clearing the app's data, so it begins from the same world (Ayesha signed in, at Grove Coffee, 5 pm) and depends on no other flow.
- A new picture or font file added by a branch is **not** put in the APK on the laptop: it needs a new build before the flows can show it. On GitHub a new one makes a new native part by itself.

## When a new build is needed

On GitHub never by hand: it builds its own. On the laptop, the run compares the native fingerprint of the checkout with the APK's and stops if they differ (`docs/PREVIEWS.md`, "When a new build is needed"). After a new preview build, change `BUILD_ID` and `BASE_APK` at the top of `run.mjs` and download the APK:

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

- **Pictures instead of flows:** fill in `pictures` with boards of the design sheet (`8.5 9.`, or `all`) and write `none` for the flows. The artifact `pictures` holds each board as an iPhone draws it. `native/looks.yaml` adds what only a tap brings up: the keyboard in a chat and on a form, the day and time choosers, the camera screens. For the same boards from Android, start **Android flows** with `flows` on `none` and the boards filled in.
- **The phone takes a touch away.** On a busy Mac the simulator's touch screen can go for a moment with the finger still down. The app is told that the touch was cancelled, so the tap does nothing, as it should. The phone's log says so ("cancel -- digitizer did disappear"). Only when that line stands after the last touch of a failed flow does `run-ios.mjs` run the flow once more; the table then says **Unsteady**, and the first try is kept in `<flow>-touch-taken`. A button that does not work fails as before.
- **Before the packages check** a line says whether Google can come back into the app: its client id and the address it returns to, read from the built app and compared with `app.config.ts`.

On a Mac with Xcode: `node e2e/run-ios.mjs flows <the .app> 01`, or `pictures <the .app> 8.5`.

For a flow to work on both phones:

- `back` is Android only. Use `common/back.yaml` (`back.yaml` from inside `common/`), which swipes from the left edge on an iPhone.
- Texts inside something you can tap are hidden on an iPhone when it has its own spoken label. Check the label there: `'4 of 6|(Grove Coffee, .*, )?4 of 6 punches, .*'` takes either.
- The keyboard covers the lower half of the app on both phones. A screen with something to write in stands in `AboveKeyboard` (`app/src/components/AboveKeyboard.tsx`), or its button cannot be tapped. Flows 10, 29 and 39 look for the field and tap the button while the keyboard is open: under it, neither is found.
- `hideKeyboard` fails on an iPhone's number keys. Use `common/hide-keyboard.yaml` where the next thing can be reached with the keyboard open, which it then proves, and `common/keyboard-away.yaml` for something that stands under the keyboard.
- An iPhone says in words which of several choices is chosen: `text: 'radio button, checked'` instead of `checked: true`.
- An iPhone keeps its keychain when an app's data is cleared, so a fresh start needs `clearKeychain: true` beside `clearState: true` (`common/start.yaml` has both).

## How things move

A picture of a screen at rest cannot show that something stands still under a finger, jumps when it is touched again, or ends in the wrong place. `node e2e/motion.mjs` plays such movements on an emulator left up with `--install-only`, by hand only (on GitHub: `-f motion=all`, or words from their names). It is evidence to look at, not a check that passes or fails.

The finger is `device/Finger.java`, which the phone runs itself: `adb shell input swipe` takes a quarter of a second to start, so it cannot come back while something is still moving. In `e2e/.out/motion/` each movement has a film, with a cross under the finger, and a list with the time of every touch, the places read while the finger held still (points from the top left) and the places at the end. GitHub's emulator draws a few frames a second at worst: a film shows where things go, not how smooth it is, and what a hand feels needs a real phone. `--still` plays it with less motion asked for, and `--phone 1080x2400x420` on a phone of that size and density, for edges. A new movement is one line in `MOVES`: its board, what the finger starts on, and its path in points and milliseconds.

## Reading a failure

`e2e/.out/fail/<flow>/` (ignored by git) holds, for a failed flow only:

| File | What it is |
|---|---|
| `maestro.txt` | Every step. Look for `FAILED` or `Exception`. |
| `screen.txt` | The text and `testID`s on screen at the end. Read this before the picture. |
| `screen.png` | The picture. |
| `logcat.txt` | The phone's whole log since the flow began, with times. The app's own lines say `ReactNativeJS`, a crash `AndroidRuntime` or `DEBUG`. |
| `windows.txt` | Which windows the phone had, and whether the app's was drawn. |
| `maestro.log` | Maestro's own log, with the time of every step. `maestro.txt` has no times: a flow that ran into its 10 minutes looks there as if it had hung at its last step. |
| `silent/` | Only after a flow went silent: `verdict.txt` first (next section). |

`e2e/.out/emulator.log` is the emulator's own. If the app is wrong, leave the flow failing and report the bug: do not weaken the check. A flow that has failed four times is left failing and noted for the owner (D106).

The log of every flow, passed or not, is in `e2e/.out/logs/` and in the artifact `results flows N`.

## When the phone is at fault

Four things go wrong on the emulator that no person would ever see. `run.mjs` knows each by its own sign. The first is kept from happening, and only the signs of the other three let a flow run again.

**Android kills the app as it starts, and the logo stays.** Every flow begins by clearing the app's data. Cleared while it is on screen, the app is still being closed for Android: after one second ("Destroy timeout of remove-task, attempt to kill Task" in the phone's log) it kills whatever process the app then has. Maestro opens the app about one second after the clearing, so now and then that is the new process ("Killing ... remove task"). Nothing starts another one: the phone's own splash stays, and JavaScript never runs. It looks as if the app were dead at its start, and Maestro waits its 90 seconds for nothing. NUMBERS

`common/start.yaml` therefore leaves the app with the Home key before it clears it: an app that is not on screen is gone at once and Android starts no timer. The 90 seconds stay, and there is no second try: a logo that stays is a failure. Should it be this one after all, the table says "Android killed the app as it started".

**Android's opening animation gets stuck.** Android 14 lays a picture over an app that opens and hands it to the app, which has 2 seconds to take it. On a slow machine the very first start after an install can miss that. Android then takes the picture away itself, and from there on believes that the app is still opening, until it is closed ("Activity transferring splash screen timeout", then "Timed out waiting for animations to complete ... starting_reveal" in the phone's log). Maestro's touches wait for the end of every animation, 5 seconds for the finger down and 5 for up. So every tap takes 10 seconds: a bar that stays 5 seconds is gone before Maestro looks, and a long flow runs into its 10 minutes and looks like a hang. A real finger does not wait: a swipe and the back key were answered in under a second on the same screen.

**The app has a part in it.** With the app from before piece 2 (`1e10889a`) this was 1 of 111 first starts on one kind of slow machine; since the app opens on Explore it is 29 of 110 on the same kind. Measured on the first start, the longest stretch in which the app's main thread draws no frame went from about 0.75 to 1.05 seconds, and it is longer still in the starts that get stuck. Nearly all of that time is Skia drawing canvases for the first time, on the main thread, and waiting for the graphics processor to build its programs; Android's message with the picture waits behind it. Explore has a canvas for each street band and one for each café it draws (`StreetBands` and `CafeIconCanvasLoader` in `app/src/components/map/ScrollMap.tsx`), more than Home had. That these are the reason is likely, not proven: nobody has yet tried the app without them. A phone with a real graphics processor needs less time; how much, only a cheap phone can tell.

What `run.mjs` does about it:

1. It opens the app once after the install (`openOnce`), so no flow meets the very first start: 0 of 87 in a trial, and 1 of the first 46 machines since. The table says how long that start held the main thread, so a slower one is seen. One machine of a run does not: the very first start is what `00-first-start` checks there (below).
2. If it still happens, it sees Android's line at the first tap, stops the flow and starts it again, twice at most. The table says **Unsteady** with the reason. A flow in which a check has failed is left alone.

**The very first start is checked once a run.** `flows/00-first-start.yaml` runs first on the machine that has it, on an app that was installed and never opened: it must open, reach the map with a café at the front, and a tap on that café must raise its sheet. After it, `run.mjs` asks the phone: an entry for the app in the crash log, no process, or something else on top fails the check, also when every step passed. A start that Android's opening animation got stuck in is tried again, twice at most, on a new install, only while the app is alive, on top and without a crash. The table then says **Unsteady**. An app that closed is never started again. It runs on Android only.

**Maestro goes silent.** Nothing new for 110 seconds, or it ends without naming a step. `silence.mjs` then asks everybody and keeps the answers in `silent/`: where Maestro waits (`maestro-threads.txt`), what each thread of the app and of Maestro's driver does (`app-threads.txt`, `driver-threads.txt`), whether the app's main thread answers, the memory and the processor (`phone.txt`), and with Maestro gone whether the app still opens two links and follows a swipe.

- The app answered: the phone gets a clean driver (or a restart, if Maestro still cannot read the screen) and the flow runs once more. The table says **Silent, then passed**.
- **The app was frozen or had stopped:** the flow failed, and there is no second run.

An app that freezes seldom gets this far: Maestro goes on, does not find the next thing and says `FAILED` within half a minute (tried by stopping the app's process).

**Maestro was stopped from outside.** For 21 seconds it is then still on Maestro's own list (`~/.maestro/sessions`), so the next Maestro believes that the phone's driver is in use, starts none and dies in its first seconds with "Device server died" (only in `maestro.log`). So after every flow that was stopped, its driver is taken off the phone and its name off the list.

## Speed

How much work the app does, one version against another, on GitHub's emulator with two processor cores and 2 GB:

```sh
gh run list --workflow "Android flows" --branch <branch>            # a run of the last three days gives the native part
gh workflow run speed.yml --ref <branch> -f app_run=<its id>        # the branch against main, about an hour
gh workflow run speed.yml --ref <branch> -f app_run=<its id> -f only=map,pass   # some parts: Home, map, lists, memory, pass, counter
```

The run's page gets one table, `main` beside the branch. `measure.mjs` walks both versions twice, in turn, on the same machine; `device/measure.js` goes in front of the test bundle, never in the app, and counts. How to read it:

- **Counts first:** components drawn, modules run, native views, and in the log frames and the names of what was drawn. They are the same on every machine.
- **Milliseconds of processor** only say which of two versions does less, and only in one run: the machines differ by half. A cheap phone needs several times as long.
- **"Drawing" is far too high**, as the processor stands in for the graphics card. Only a large difference means something.
- **A list or a map is only as heavy as it is long.** The invented city has eleven cafés on its map. Try sixty before saying that a change to either helps or harms.

What it found in December 2026, so that nobody puts it back: an icon from `lucide-react-native` must come from its own file (`app/babel/one-icon-each.js` does that by itself); a café drawn outside the map is one image and not an SVG of forty shapes (`components/map/cafeImage.ts`); a long map or list holds what is near the screen; a Skia canvas that renders again is drawn again, so it is memoised (`StreetCanvas`); what changes each second is a small component of its own (`useSecondsLeft`); a picture from a link needs `resizeMethod="resize"`, or Android unpacks it whole.

**What only a real cheap phone can tell.** Five minutes by hand, on a phone with 3 GB of memory or less:

1. Close the app fully, open it, and count until the map shows. Again straight after. Write both down, and the model of the phone.
2. On the map, swipe ten times fast. Every swipe moves one café, and streets and cafés move together.
3. Open a café's sheet, flick it up to the full page and back down. It follows the finger.
4. Open the pass and wait for two new codes. The pink bar runs evenly, and the new code comes without a jump.
5. Have the counter phone scan that pass in a dim corner. From holding it up to the punch: under five seconds.
6. Fling the ranked list of the whole city and a long chat to the end. No empty rows, no stutter.
7. Go round the four tabs for a minute, open the camera app, come back. The app is where it was and did not start again.
8. After ten minutes of this, feel the back of the phone. Warm is fine, hot is not.

## Adding or changing a flow

A flow is a file in `flows/` (`NN-name.yaml`, run in name order, or in the order you name them). Shared steps are in `flows/common/`: `start.yaml` (fresh world, on Explore, where the app opens), `home.yaml` (from there to the Home tab), `show-card.yaml` (from Home, the punch card of Grove Coffee and its code), `settings.yaml` (from Home over Your page to Settings), `preview-part.yaml` (some parts of the preview page: who is on the phone, the counter, the location) `preview-barista.yaml` (the simulated barista) `signed-out.yaml` (nobody on the phone, on the Home tab) `counter-shift.yaml` and `counter-juniper.yaml` (counter phone, name and PIN), `play-as.yaml` (another person on the phone), `map-alone.yaml` (the map with no sheet over it) the four `community-*.yaml` steps of `09-communities.yaml` and `delete-throwaway.yaml` of `11-profile.yaml`; those two flows run them once in the whole app and once in the first version. Each job keeps its own flow current.

From number 50 a flow is a journey: it goes through several parts by tapping, as a person does, and looks at what each part shows after something changed in another. What one phone with an invented world cannot play (two phones at the same moment, an answer that is lost and sent again) stands in `supabase/tests/350` to `355`, one test for each journey, on the server's own functions.

- Find things by `testID` (`{id: ...}`) or by the words on screen (a regular expression that must match the whole text).
- A time has a space that does not break before am and pm: write it as a dot (`'.*9 to 11.pm.*'`), or the words never match, and an `assertNotVisible` always passes.
- Wait for something (`extendedWaitUntil`), never for a number of seconds.
- Check what matters (the right card, the punch count before and after), not only that a tap worked.
- The host's scanner has no camera on an emulator: `common/door-ticket.yaml` shows it one simulated ticket and waits for the answer.
- A button that stays at the bottom of a form stands above the keyboard. One at the end of what scrolls can lie behind it on this small phone: run `common/hide-keyboard.yaml` before tapping it. Buttons below the fold need `scrollUntilVisible`.
- The simulated barista scans and redeems 2.5 seconds after a code shows. To check the code itself, turn that off on the preview page first (see `03-check-in.yaml` and `05-redeem.yaml`).
- To write a flow, keep the emulator up (`--keep`) and use `C:\Android\maestro\bin\maestro.bat --device emulator-5580 hierarchy --compact`.

The app's id is read from the APK, which has it from `app/app.config.ts`. A flow file that opens another id stops the run at once.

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
