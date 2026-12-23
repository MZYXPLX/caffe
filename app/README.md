# Commotion app

The Commotion mobile app: Expo (React Native) with TypeScript and Expo Router. Customer and staff modes will live in this one app. Product rules and design rules are in the root `CLAUDE.md`.

## Install

You need Node 24 (see `.nvmrc`; with nvm run `nvm use`).

```sh
cd app
npm ci
```

## Run locally

```sh
cp .env.example .env.local   # then fill in the Supabase values, see "Environment values"
npm start                    # Expo dev server; press a for Android, w for web
```

`APP_ENV` picks the environment: `dev` (default), `staging` or `prod`. It is read in `app.config.ts` and sets the app name, the Android package and iOS bundle id, and `extra.appEnv`:

| APP_ENV   | App name          | App id                     |
| --------- | ----------------- | -------------------------- |
| `dev`     | Commotion dev     | `app.thecommotion.dev`     |
| `staging` | Commotion staging | `app.thecommotion.staging` |
| `prod`    | Commotion         | `app.thecommotion`         |

Different ids mean all three can be installed on one phone. The `prod` id is permanent once a build is uploaded to Google Play or the App Store. What the native build holds (packages, permissions, links) is in `docs/contracts/native.md`.

In dev and staging the home screen shows a small line under "Commotion" with the environment and whether Supabase answered, for example "dev · server reachable", and a second line naming the running update or "Built-in code". Production shows nothing extra. For example:

```sh
APP_ENV=staging npx expo config --type public
```

To build and run a native debug build on a connected device or emulator (needs Android Studio and JDK 17):

```sh
npx expo run:android
```

## Staff mode scanner

The counter phone reads check-in codes with `expo-camera` (QR only). It is a native module, so a development or staging build made before it was added must be rebuilt. The web preview cannot do a real scan: in a dev or staging web preview, `window.caffeMockScan('caffe1:<device_id>:<code>')` in the browser console hands the scanner a code as the camera would. It does not exist on a phone or in production.

## Environment values

The app reads two public values: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the project's publishable key). `src/lib/supabase.ts` throws a clear error naming any that are missing. They are never committed.

- **Local work:** `app/.env.local` (git-ignored). Copy `.env.example` and paste the values from the Supabase dashboard of `caffe-dev` (Project Settings, API keys).
- **EAS builds:** EAS environment variables on the `@mzyxplx/caffe` project, set for the `development` and `preview` environments. View or change them on expo.dev (Project, Environment variables) or with `npx eas-cli env:list --environment development`.
- Never put the secret or service role key in the app. It belongs only in server code (edge functions, from M3).

Both `development` and `preview` point at `caffe-dev` for now. Staging and production Supabase projects come later.

## EAS builds

The app is linked to the EAS project `@mzyxplx/caffe` (id in `app.config.ts`). Profiles in `eas.json`:

| Profile       | APP_ENV   | Output                            | Use                                                                       |
| ------------- | --------- | --------------------------------- | ------------------------------------------------------------------------- |
| `development` | `dev`     | Android APK, iPhone app           | Development client. Loads JavaScript from `npm start` on your computer.   |
| `preview`     | `staging` | Android APK, iPhone app           | Standalone build for test phones. Takes updates on the `preview` channel. |
| `production`  | `prod`    | For Google Play and the App Store | Defined only. Do not build or upload until the PM says so.                |

Log in once with `npx eas-cli login` (each person uses their own Expo account, added to the project). Then, in `app/`:

```sh
npx eas-cli build --platform android --profile preview       # installable test build
npx eas-cli build --platform android --profile development   # development client
```

When the build finishes, EAS prints a link and a QR code. Open it on the Android phone, download the APK and install it (allow installs from the browser if Android asks). Builds are listed at https://expo.dev/accounts/mzyxplx/projects/caffe/builds.

To use the development client: install it, run `npm start` in `app/` on a computer on the same Wi-Fi, and scan the QR code from the app's launcher. Its Supabase values come from `app/.env.local` on that computer.

Signing keys are generated and kept by EAS. CI does not run EAS; it still builds its own debug APK.

**Preview updates.** The preview build takes over-the-air updates, so new screens reach a test phone without reinstalling. How to publish one, check it arrived and when a new build is needed instead: [`docs/PREVIEWS.md`](../docs/PREVIEWS.md).

## Supabase

The `supabase/` folder at the repo root holds the Supabase CLI config and migrations. The dev project is `caffe-dev` (region ap-south-1, Mumbai). Staging and production projects are not created yet.

Install the [Supabase CLI](https://supabase.com/docs/guides/cli), log in with `supabase login`, then link once from the repo root (the project ref is in the dashboard URL of `caffe-dev`):

```sh
supabase link --project-ref <caffe-dev project ref>
```

Migrations:

```sh
supabase migration new <name>          # creates supabase/migrations/<timestamp>_<name>.sql
supabase db push --linked              # applies new migrations to the linked project
supabase migration list --linked       # shows which migrations are applied
```

The first migration enables PostGIS in the `extensions` schema. Schema changes go only through migrations, never by hand in the dashboard.

## Checks

```sh
npm run lint        # ESLint with the Expo config and Prettier
npm run typecheck   # tsc --noEmit, strict mode
npm test            # Jest with jest-expo
npm run format      # rewrite files with Prettier
```

## Continuous integration

`.github/workflows/app-ci.yml` runs on every push and pull request that touches `app/`:

1. Lint, typecheck and test.
2. `npx expo prebuild --platform android`, then `./gradlew assembleDebug` for arm64-v8a only (current Android phones; it will not install on an x86_64 emulator).

The debug APK is uploaded as the workflow artifact `caffe-dev-debug-apk`. Open the run in the repository's Actions tab and download it from the Artifacts section at the bottom of the run summary. It is kept for 14 days. No Expo account, signing keys or secrets are used.

## Design system

Tokens and components follow the root `CLAUDE.md` ("Design rules") and the canvas boards in `design/canvas/` (`Main.dc.html` for tokens, `Components.dc.html` for components).

- **Tokens** live in `src/theme/`: `colors.ts` (every colour), `layout.ts` (4px spacing scale, gutter, radii, tap targets, button heights, icon sizes, focus ring), `typography.ts` (font families and the type scale) and `fonts.ts` (font files). Import from `src/theme`.
- **No colour literals outside `src/theme/`.** A test (`__tests__/theme.test.ts`) fails if any file in `src/` writes a hex or rgba colour elsewhere, or a radius above 24.
- **Fonts:** Lora 500 and Atkinson Hyperlegible Next 400 and 600 from the `@expo-google-fonts` packages (SIL Open Font License 1.1, licence files in each package). They load in `src/app/_layout.tsx`; the splash screen stays up until they are ready. Each weight is its own family, so set `weight` on `Text`, never `fontWeight`.
- **Icons:** `lucide-react-native` drawn with `react-native-svg`. Always use the `Icon` component, which fixes the 1.5px stroke and takes a colour token.
- **Components** live in `src/components/ui/` and are exported from `src/components/ui`. They follow the shared parts on page 3 of the design sheet (`design/BOARDS.md`): `Text`, `Heading`, `Body`, `Label`, `Icon`, `Button`, `FilterChip`, `StatusChip`, `Card`, `InnerBox`, `TextField`, `PhoneField`, `CodeInput`, `Stepper`, `TopBar`, `StaffBand`, `TabBar`, `LeaderboardSwitch`, `Toast`, `RulesBox`, `RatingRow`, `CafeListCard`, `ReviewCard`, `LockedReview`, `LeaderboardRow`, `ChallengeCard`, `NotificationRow`, `EmptyState`, `EventButton` (every RSVP state), `PunchCups`, `MiniPunchRow`, `CommunityMark`, `QrCode`, `CodeTimer`, `CheckInCode`, `CafeIcon`, `Sheet`. Pages use them as they are; a page that needs a different look asks for a change to the part, not a copy.
- **Café icons** (boards 3.9, 4.1, 4.2): eight buildings in six paints, ported from `design/source/cafes.js` into `src/lib/cafeIcon/`, one set of shapes for both drawings. `CafeIcon` draws one with `react-native-svg` for lists, cards and headers; on the map `CafeIconDrawing` (`src/components/map/CafeIconSkia.tsx`) draws it with React Native Skia from cached pictures, so 40 cafés stay cheap. A café's look is `{ building, paint }`; its status (pink, cyan, white, closed, focused, reward) only changes the sign, label and ring.
- **Streets behind pages:** `BlockTop` (board 3.10) and `SheetMap` (board 3.11) in `src/components/map/` draw streets taken from the boards' drawings by `node scripts/extract-streets.mjs`, which writes `src/components/map/streets/` and the colours in `src/theme/streets.ts`. Run it again when those boards change, then `npx prettier --write`.
- **Skia:** on the web Skia needs CanvasKit: `npm run web` copies `canvaskit.wasm` into `public/` (git-ignored), and Skia drawings load after it. In Jest, `jest.setup.js` stands Skia's components in with plain elements.
- **QR codes** are encoded with the `qrcode` package and drawn with `react-native-svg`.
- Text scales with the system font. Never give text or a control a fixed height: use `minHeight` and padding. Headlines and café names stop at 150% so long words do not break mid-word; tab labels stay at 12.

### Board pictures

`scripts/shoot-boards.mjs` takes pictures of the web app and puts them beside the design sheet's boards, to compare them. It drives Chrome (set `CHROME_PATH` if it is not in the usual place) over the DevTools protocol, with no extra package.

1. Run the web app in dev: `npm run web` (it serves http://localhost:8081). Or export it, `npx expo export --platform web`, and pass `--dist dist`: the script serves that folder itself.
2. Name the boards by their number on the sheet and pick a folder outside the repo:

```
node scripts/shoot-boards.mjs --out ../../shots 5.1 8.7:2 3.1=gallery
```

- `5.1` opens `/preview?board=5.1`, which sets the simulated world for that board and opens its screen. `8.7:2` is the second board numbered 8.7 on the preview page. `3.1=gallery` shoots a path of the app (here `/gallery`, whole length, in slices) against board 3.1.
- Each is shot at 390 wide, 360 wide, and 360 wide with text at 200%. `<out>/<number>.html` shows the pictures beside `design/images/<Name>.webp`; `<out>/index.html` lists every page in the folder.
- `--wait <ms>` (default 3000) gives slow first loads more time.

`/preview?board=5.1&text=2` also works by hand in a dev or staging web build: it opens the board at once, with text at 200%. Boards live in `src/data/sim/boards/`, one file per page group, each labelled with its number on the sheet.

### Component gallery

The gallery shows every component in every state. It exists only in dev and staging builds; in production the route sends you home.

- In the app: run `npm start`, open the app, and tap "Open the component gallery" on the home screen.
- On the web: run `npm run web` and open http://localhost:8081/gallery. To check a 360 wide screen, set the browser's device toolbar to 360 wide. The web has no system font size, so the gallery has a "Text 200%" switch (or open `/gallery?text=2`) that draws the Commotion text components at 200%, with the same caps a phone applies. Text inputs are not scaled by it; check those on a phone.
- On a phone at the largest font: install the preview build (see "EAS builds"), set Android Settings, Display, Font size to the largest (and Display size larger if you want the worst case), then open Commotion staging and tap "Open the component gallery".

## Layout

| Path                      | What it is                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/app/`                | Expo Router routes. Every file is a screen; `_layout.tsx` files are navigators.                                                                  |
| `src/theme/`              | Design tokens: colours, spacing, radii, sizes, type scale and fonts.                                                                             |
| `src/lib/supabase.ts`     | The Supabase client and the server health check.                                                                                                 |
| `src/lib/appEnv.ts`       | Reads the build's environment (dev, staging or prod).                                                                                            |
| `src/components/ui/`      | Design system components: text, icon, button, chips, card, text fields, sheet, tab bar, staff band, punch row, community mark, QR code, stepper. |
| `src/components/map/`     | The isometric night Explore map, drawn with Skia: streets, café icons and labels.                                                                |
| `src/components/gallery/` | Sections of the component gallery.                                                                                                               |
| `src/components/`         | Other shared components.                                                                                                                         |
| `src/app/gallery.tsx`     | Component gallery (dev and staging only).                                                                                                        |
| `eas.json`                | EAS build profiles.                                                                                                                              |
| `scripts/`                | Node scripts: publishing a preview update, board pictures, streets from the boards.                                                              |
| `__tests__/`              | Jest tests.                                                                                                                                      |
| `app.config.ts`           | Expo config and environment selection.                                                                                                           |

`android/` and `ios/` are generated by `expo prebuild` and are not committed.
