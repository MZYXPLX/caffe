# Preview updates

The owner's phone has the **preview build**, Commotion staging (`com.caffeapp.staging`). Builds made before 16 Dec 2026 are called Caffe staging. Workers send new screens to it over the air with EAS Update (D52): no computer and no reinstall, unless native code changes.

There is **one preview channel**, so the newest update wins. Publishing replaces what was on the phone, including another branch's screens. Before publishing, merge the latest `main` into your branch, and publish only when the PM asks (one worker at a time, D46).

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
3. stops if the latest preview build cannot run this code (see "When a new build is needed");
4. runs `eas update --channel preview --environment preview --platform android`. The Supabase URL and key come from the EAS `preview` environment; local `.env` files are ignored.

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

## When a new build is needed

An update carries only JavaScript and assets. Each build has a **runtime version**, a fingerprint of everything native (`runtimeVersion: { policy: 'fingerprint' }` in `app.config.ts`), and only receives updates with the same one. So an update can never land on a build with different native code; it is simply not delivered.

The fingerprint changes, and a new build is needed, when you:

- add, remove or upgrade a package with native code (most things `npx expo install` adds), or upgrade the Expo SDK;
- change the app config: name, icons, splash screen, plugins, permissions, app id, `extra` or update settings;
- change the `scripts` in `app/package.json` or `app/.gitignore` (the fingerprint includes both).

`npm run publish:preview -- --check` tells you which case you are in.

To make the build, with your work committed, from `app/`:

```sh
npx -y eas-cli build --platform android --profile preview --non-interactive
```

It takes a while, so run it in the background. Send the PM the build page link. The owner opens it on the phone and installs the APK over the old app; updates published for the older build no longer reach it.

## Undo a bad update

Either publish an earlier good update again, or go back to the code in the build. From `app/`, with the group id from `update:list` and the runtime version from `npm run publish:preview -- --check` ("Latest preview build"):

```sh
npx -y eas-cli update:republish --group <group id> --destination-channel preview --message "back to <step>" --non-interactive
npx -y eas-cli update:roll-back-to-embedded --channel preview --runtime-version <runtime version> --message "back to built-in code" --non-interactive
```

The phone picks this up like any other update.

## What the app does

Only in dev and staging builds: it looks for an update at launch and each time it comes back to the front, and shows the Restart bar once one has downloaded. A production build has updates switched off, and the `production` build profile has no channel.
