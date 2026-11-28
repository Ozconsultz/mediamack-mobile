# Mediamack for Android

![Mediamack banner](assets/banner.png)

A React Native (Expo + TypeScript) client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). It provides native screens for reviews, a native Gistwheel community feed, and mobile extras: offline caching, bookmarks and an optional biometric app lock. Push notifications, in-app registration and native photo uploads are enabled when the optional companion plugin is active.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`) + Gistwheel APIs (`/wp-json/gistwheel/v1/*`, `/wp-json/buddynext/v1/*`) |
| WordPress companion plugin | Optional, private repository: `wp-content/plugins/mediamack-mobile/` on the site |
| Capability detection | Public `/wp-json/` index (`namespaces`, `authentication.application_passwords`) |
| Auth | Plugin bearer tokens when active; otherwise WordPress Application Passwords via Basic Auth |
| Offline | TanStack Query cache persisted with AsyncStorage (7 days) |
| Push | `expo-notifications` + Expo Push Service; registration requires the companion plugin |
| Media | `expo-image-picker` / `expo-camera` → WordPress media library; gated by upload permission |
| Builds | EAS Build, GitHub Actions, signed APK attached to each GitHub release |

## Local setup

```bash
npm install
npm start
```

Use Expo Go for UI work. Native modules (biometrics, notifications, camera, APK install) need a development build:

```bash
npx eas-cli login
npx eas-cli init            # links this project to your Expo account (writes the real projectId into app.json)
npx eas-cli build --platform android --profile development
```

Point the app at another WordPress site by changing `extra.apiBaseUrl` in `app.json`.

## WordPress setup

The app works without any server-side changes:

- Public posts, categories, search, media and Gistwheel reviews use the existing REST APIs.
- Bookmarks, offline cache, biometric lock and APK updates are device-side.
- Sign-in uses WordPress Application Passwords (built into core). Users generate one in their WordPress profile and paste it into the app.
- Registration, native photo uploads for ordinary users and push notifications are hidden when the site does not support them.

To enable the full experience, install the optional plugin:

1. Download the latest installable ZIP from the private companion-plugin repository and upload it via **Plugins → Add New → Upload Plugin**. The plugin source is deliberately not stored in this public app repository.
2. Activate **Mediamack Mobile** in WordPress. Activation creates `wp_mediamack_tokens` and `wp_mediamack_push_tokens`.
3. In **Settings → General**, enable *Membership → Anyone can register* if you want in-app registration.
4. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns site info.

The app detects the plugin at launch from the `/wp-json/` index, so installing it later does not require an APK rebuild.

When active, the plugin:

- authenticates bearer tokens on every REST request (`determine_current_user`), so core WordPress and Gistwheel endpoints work with the same token;
- grants `upload_files` only to token-authenticated app users so reviews can include photos;
- registers/unregisters Expo push tokens;
- sends a push to all registered devices when a post is published.

## Push notification credentials

Push notifications are only registered when the companion plugin is detected. Expo Push Service also requires an EAS project (created by `eas init`), and EAS manages Android/FCM credentials for cloud builds. After enabling the plugin and building with a real EAS project id, verify that publishing a post delivers a notification.

The existing OneSignal web-push plugin on the site is untouched; mobile notifications go through Expo and can be extended to other providers later without changing the app's UI code.

## Releasing an APK

1. Bump `version` and `android.versionCode` in `app.json`.
2. Commit and push a tag: `git tag v1.0.0 && git push origin v1.0.0`.
3. `build-apk.yml` builds a signed APK with EAS and attaches it to the GitHub release.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/accounts/<account>/settings/access-tokens`.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling.

## Credentials and release blockers

The app code is complete; the remaining items are external credentials:

| Item | Where to get it | What it unblocks |
| --- | --- | --- |
| Expo login / `EXPO_TOKEN` | `https://expo.dev/settings/access-tokens` | EAS project creation and cloud APK builds. Add the token as the GitHub repository secret `EXPO_TOKEN`, or run `npx eas-cli login` locally. |
| Real EAS project ID | `npx eas-cli init` after authenticating | Replaces the placeholder in `app.json`; also required for push notifications. |
| Android signing key | EAS generates and stores it on the first cloud build | Keeps sideloaded installs upgradeable. Use the same key for every release. |
| Plugin updater token | GitHub fine-grained PAT with **Contents: Read-only** on `Ozconsultz/mediamack-mobile-plugin` | Lets WP Admin check and install private plugin releases. Enter it at **Settings → Mediamack Mobile** on the site. |

Once `EXPO_TOKEN` is available, the remaining release commands are:

```bash
npx eas-cli init
git tag v1.0.0 && git push origin v1.0.0
```

The `Build signed APK` workflow then builds and attaches the APK to the GitHub release.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and downloads the signed APK in the background by default. The user can turn this off in **Settings → Automatic updates**. When a download is ready, the app opens an install prompt; Android requires the final confirmation for sideloaded APKs. If installation is not possible, the user is sent to the release page.

## Useful commands

```bash
npm run start       # Metro dev server
npm run android     # run on a connected device/emulator
npx tsc --noEmit    # typecheck (same as CI)
npx eas-cli build --platform android --profile production
```

## Notes

- The **Gistwheel** tab renders the public community feed natively from `buddynext/v1/feed/explore`; the full website remains one tap away.
- Article bodies are rendered locally with styled HTML and a resize-aware height, so images and embedded content do not get clipped.
- Reviews use the existing Gistwheel REST API, including rating summaries, helpful votes and item requests.
- Bookmarks and notification history are stored on the device; account data stays on the WordPress site.
