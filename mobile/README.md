# Task Tracker for Android

The Expo (React Native) app for Task Tracker. It talks to the web app's `/api/v1`, and shares types and validation with it from `../lib`, so clone the whole repository.

## You need

- Node.js 22 and npm.
- A free [Expo account](https://expo.dev/signup) to build APKs.
- An Android phone, or an emulator from Android Studio.
- A running API: the web app on your machine, or a deployment that has `/api/v1`.

```bash
git clone https://github.com/Rajnish-J/Task-Tracker.git
cd Task-Tracker/mobile
npm ci
```

All commands below run in `mobile/`.

## Environment

| Variable | Used for | Default |
| --- | --- | --- |
| `API_URL` | Base URL of the web app, no trailing slash | `http://10.0.2.2:3000` (the host machine, seen from an emulator) in development; `https://task-tracker-gray-mu.vercel.app` otherwise |
| `APP_ENV` | `development`, `preview` or `production`; set by the EAS profiles | `development` |
| `EAS_PROJECT_ID` | Overrides the project id in `app.config.ts` | unset |

The app holds no secrets. The server's variables are described in [`../.env.example`](../.env.example).

## First-time EAS setup (once per project)

1. `npm install -g eas-cli`, then `eas login`.
2. `eas init`. It creates the project and prints its id. It cannot write to `app.config.ts`, so paste the id there as the default of `easProjectId`, and commit it.
3. The first build asks to generate an Android keystore. Say yes: EAS stores it and signs every later build with it.
4. Download a backup with `eas credentials -p android` and keep it somewhere safe, outside the repository. Without that key, a new APK cannot upgrade an installed one.

If you are joining an existing project, you only need `eas login` with an account that has access to it.

## Run in a development build

Expo Go is not enough: the app uses its own URL scheme and local notifications.

1. Start the API from the repository root: `npm install`, set up `.env`, then `npm run dev`.
2. Build and install the development client (once, and again after native dependencies or `app.config.ts` change): `npm run build:dev`.
3. Start Metro: `npm run dev-client`.

On a physical phone, use your computer's LAN address, with the phone on the same network:

```bash
API_URL=http://192.168.1.20:3000 npm run dev-client
```

Email sign-in works against a local server. Google sign-in needs a server address that is registered in the Google OAuth client (`BETTER_AUTH_URL`), and a private LAN address cannot be registered, so test it against a deployment.

## Build and install the APK

```bash
npm run build:preview      # for testing
npm run build:production   # for release
```

Both produce a signed APK. To build against another server, change `API_URL` in that profile in `eas.json`; a variable set in your shell does not reach the EAS build servers.

To install: open the build's link (printed when it finishes) on the phone, download the APK, and allow installs from that source when Android asks. With a cable, `adb install -r <file>.apk` works too.

Publishing a release and forcing old versions to update: [docs/release.md](docs/release.md).

## Checks

```bash
npm run lint
npm run typecheck
npm test
```

Manual testing: [docs/qa-matrix.md](docs/qa-matrix.md).

## Icons

`node scripts/make-icons.mjs` redraws every icon and the splash image from one SVG mark. It needs the root `npm install`, for `sharp`.
