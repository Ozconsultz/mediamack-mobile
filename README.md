# Mediamack for Android

A React Native (Expo + TypeScript) client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). It provides native screens for the parts people use most, a full-website tab for everything else, and mobile extras: push notifications, offline caching, camera/photo uploads and an optional biometric app lock.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`) + Gistwheel REST API (`/wp-json/gistwheel/v1/*`) |
| WordPress companion plugin | `wp-content/plugins/mediamack-mobile/` in the site repo |
| Auth | Opaque bearer tokens (SHA-256 hashed in DB), rotating refresh tokens in Expo SecureStore |
| Offline | TanStack Query cache persisted with AsyncStorage (7 days) |
| Push | `expo-notifications` + Expo Push Service, tokens registered by the companion plugin |
| Media | `expo-image-picker` / `expo-camera` → WordPress media library |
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

1. Copy `wordpress-plugin/mediamack-mobile/` from this repository into the site's `wp-content/plugins/` directory. The same copy is also installed locally at `C:\laragon\www\mediamack\wp-content\plugins\mediamack-mobile\`.
2. Activate **Mediamack Mobile** in WordPress. Activation creates `wp_mediamack_tokens` and `wp_mediamack_push_tokens`.
3. In **Settings → General**, enable *Membership → Anyone can register* if you want in-app registration. Otherwise users can still sign in with existing accounts.
4. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns site info.

The plugin:

- authenticates bearer tokens on every REST request (`determine_current_user`), so core WordPress and Gistwheel endpoints work with the same token;
- grants `upload_files` only to token-authenticated app users so reviews can include photos;
- registers/unregisters Expo push tokens;
- sends a push to all registered devices when a post is published.

## Push notification credentials

Expo Push Service requires an EAS project (created by `eas init`). EAS manages Android/FCM credentials for cloud builds. After the first build, verify that push tokens can be created and that publishing a post delivers a notification.

The existing OneSignal web-push plugin on the site is untouched; mobile notifications go through Expo and can be extended to other providers later without changing the app's UI code.

## Releasing an APK

1. Bump `version` and `android.versionCode` in `app.json`.
2. Commit and push a tag: `git tag v1.0.0 && git push origin v1.0.0`.
3. `build-apk.yml` builds a signed APK with EAS and attaches it to the GitHub release.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/accounts/<account>/settings/access-tokens`.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and offers to download and install the signed APK. If an installer prompt is not possible, the user is sent to the release page.

## Useful commands

```bash
npm run start       # Metro dev server
npm run android     # run on a connected device/emulator
npx tsc --noEmit    # typecheck (same as CI)
npx eas-cli build --platform android --profile production
```

## Notes

- The **Site** tab loads the real website in a WebView, so menus, ads and any feature not yet native remain available.
- Article bodies are rendered locally with styled HTML for speed; links open inside the app's WebView or in the browser.
- Reviews use the existing Gistwheel REST API, including rating summaries, helpful votes and item requests.
- Bookmarks and notification history are stored on the device; account data stays on the WordPress site.
