# Releasing the Android app

Sideloaded APKs do not update themselves. Old versions keep calling the API until their owner installs a new APK, or the server blocks them.

## Where things live

| What | Where |
| --- | --- |
| App version (`1.0.0`) | `version` in `mobile/package.json`; `app.config.ts` reads it |
| `versionCode` | EAS (`appVersionSource: remote`), raised automatically by `preview` and `production` builds |
| Latest APK | A GitHub Release tagged `android-v<version>`, with the APK attached |
| Link the app offers | `LATEST_APK_URL` in Vercel |
| Oldest version still allowed | `MIN_APP_VERSION` in Vercel |

The `android-v` prefix keeps these tags apart from the web app's `v*` release tags. EAS build links expire, so give people the GitHub Release link.

## Release a new version

1. In `mobile/`, run `npm version <patch|minor|major> --no-git-tag-version` and commit `package.json` and `package-lock.json`.
2. Run `npm run lint && npm run typecheck && npm test`.
3. Run `npm run build:production` and download the APK from the build page.
4. Install it over the previous version on a phone. It must upgrade without an uninstall.
5. Publish it:
   ```bash
   gh release create android-v1.0.1 task-tracker-1.0.1.apk --title "Android 1.0.1" --latest=false
   ```
6. In Vercel, set `LATEST_APK_URL` to the asset's download URL and redeploy.

## When to raise `MIN_APP_VERSION`

`/api/v1` changes are additive only: new endpoints and new optional fields. Those never need a raise.

Raise it only when an installed app would break or corrupt data against the new server, for example:

- a field or endpoint the app uses is removed or renamed, or changes meaning;
- the server starts requiring something old apps do not send;
- an old version has a security or data-loss bug.

Order matters: publish the new APK and set `LATEST_APK_URL` **first**, then set `MIN_APP_VERSION` and redeploy. Otherwise blocked users have nothing to install.

Apps older than `MIN_APP_VERSION` show the Update screen at next launch. An app that is offline, or cannot reach `/api/v1/meta`, is let through.

To undo a raise, lower or remove `MIN_APP_VERSION` and redeploy.

## Check the gate

```bash
curl -s https://task-tracker-gray-mu.vercel.app/api/v1/meta
```

To try it without touching production, start the web app from the repository root with both variables and point a development build at it:

```bash
MIN_APP_VERSION=99.0.0 LATEST_APK_URL=https://example.com/app.apk npm run dev
```

## Trial log

| Date | What was tried | Result |
| --- | --- | --- |
| 2026-12-18 | Local server with `MIN_APP_VERSION=1.1.0` and `LATEST_APK_URL` set, then `GET /api/v1/meta` | Passed: both values returned |
| – | Update screen on a device, and its download button | Not run |
| – | A full release through the steps above | Not run |
