# Mediamack for Android

![Mediamack banner](assets/banner.png)

A React Native (Expo + TypeScript) client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). It provides WebView-free native screens for articles, reviews and the Gistwheel community feed, plus offline caching, bookmarks and an optional biometric app lock. Push notifications, in-app registration, native photo uploads and unified social/passkey sign-in are enabled when the companion plugins and provider credentials are configured.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`), Gistwheel APIs (`/wp-json/buddynext/v1/*`) and private bridge (`/wp-json/gistwheel-bridge/v1/*`) |
| WordPress companion plugin | Optional, private repository: `wp-content/plugins/mediamack-mobile/` on the site |
| Mobile bridge plugin | Optional, private repository: `wp-content/plugins/gistwheel-mobile-bridge/`; issues SSO tokens and normalizes upstream schemas |
| Capability detection | Public `/wp-json/` index (`namespaces`, `authentication.application_passwords`) |
| Auth | Plugin bearer tokens, WordPress Application Passwords, bridge SSO tokens, and client scaffolds for Google, LinkedIn, passkey and Telegram |
| Offline | TanStack Query cache and app state persisted with MMKV (7-day cache) |
| Lists | `@shopify/flash-list` for all feed, search, saved and notification lists |
| Article rendering | Sanitized WordPress HTML rendered with `react-native-render-html`; external links use the platform browser |
| Ads | Clean native `AdSlot` placeholders; no AdSense or WebView ad embeds |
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

### Optional sign-in providers

OAuth/passkey clients are wired but disabled until public environment values are supplied at build time:

```bash
EXPO_PUBLIC_GOOGLE_CLIENT_ID=...
EXPO_PUBLIC_LINKEDIN_CLIENT_ID=...
EXPO_PUBLIC_PASSKEY_URL=https://mediamack.gistwheel.com/...passkey-start
EXPO_PUBLIC_TELEGRAM_AUTH_URL=https://mediamack.gistwheel.com/...telegram-start
```

Register `mediamack://auth` as the redirect/handoff URL for each provider. The app also accepts `mediamack://auth?token=...&id=...&username=...` callbacks from server-managed passkey and Telegram flows. Provider secrets and `BRIDGE_SECRET` must stay on the server.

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

For unified sign-in and normalized community data, also install the private **Gistwheel Mobile Bridge** plugin:

1. Download `gistwheel-mobile-bridge-*.zip` from `Ozconsultz/gistwheel-mobile-bridge` releases and upload it via **Plugins → Add New → Upload Plugin**.
2. Activate it, then add `define('BRIDGE_SECRET', '...');` to `wp-config.php` with a long random value.
3. Confirm `https://mediamack.gistwheel.com/wp-json/gistwheel-bridge/v1/config` returns bridge capabilities.
4. Add a GitHub token with read access to the private bridge repository in **Settings → Gistwheel Bridge** so WP Admin can check private updates.

The bridge uses internal REST adapters only; it never writes to BuddyNext, Jetonomy or WPMediaVerse tables.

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
2. Commit and push a tag: `git tag v1.1.0 && git push origin v1.1.0`.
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
| Provider credentials | Google/LinkedIn client IDs, Telegram bot handoff URL, passkey handoff URL and a server-side `/mediamack/v1/auth/social-exchange` signer | Enables the non-email buttons in the unified login screen. Never put client secrets or `BRIDGE_SECRET` in the app. |

Once `EXPO_TOKEN` is available, the remaining release commands are:

```bash
npx eas-cli init
git tag v1.1.0 && git push origin v1.1.0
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
- Article bodies are sanitized and rendered as native views with `react-native-render-html`; no WebView is used anywhere in the app.
- All five tabs and detail screens share `AppHeader`; avatars use `expo-image`, and lists use `FlashList`.
- External websites open in the platform browser through the native `/web` handoff screen.
- Reviews use the existing Gistwheel REST API, including rating summaries, helpful votes and item requests.
- Bookmarks, notification history and the query cache are stored in MMKV; tokens stay in the secure keystore.
- Ad spaces are native placeholders ready for `react-native-google-mobile-ads`; no AdSense scripts are embedded.
