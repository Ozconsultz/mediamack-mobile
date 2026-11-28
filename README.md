# Mediamack for Android

![Mediamack banner](assets/banner.png)

A WebView-free native Expo/React Native client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). Version **1.3.0** fixes the flows that were still broken in 1.2.0: Google/LinkedIn sign-in now reuses the website's already-registered OAuth callback, messages route to the Gistwheel bridge site, and bridge SSO tokens are correctly signed and refreshed.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## What is actually in v1.3.0

| Feature | Where to see it | What must be live |
| --- | --- | --- |
| Native Gistwheel articles | **Gistwheel** tab → “Latest Gistwheel articles”; article cards and discussion cards with `link_meta.post_id` open `/gistwheel/article/[id]` | Public `https://gistwheel.com/wp-json/wp/v2/posts`; no extra plugin needed |
| Full review detail | Tap any review in **Reviews** or on a post → `/review/[id]` with criteria bars, pros/cons, media, aggregate rating and helpful vote | Companion plugin `1.1.0+` for `/mediamack/v1/app/reviews/{id}` and Reviews Pro active |
| Messages | **Profile → Your account → Messages** → `/messages` and `/messages/[id]` | Bridge plugin active on `gistwheel.com`, `BRIDGE_SECRET` configured on Mediamack, and user signed in |
| Email OTP | **Login → Sign in with a one-time code** | Companion plugin `1.1.4+`; reuses Reviews Pro email login when available |
| Google / LinkedIn | **Login** provider buttons | Companion plugin `1.1.4+`; site credentials already used by Reviews Pro. No provider app registration change is needed |
| Passkey / Telegram | **Login** handoff buttons | Handoff URL in companion plugin settings or build-time env values |
| Server-driven config | Login buttons, feature flags and ad guidance come from `/mediamack/v1/config` | Companion plugin `1.1.0+` |
| Ad spaces | Native placeholders in Home and Reviews; status text in **Settings → Ad spaces** | AdMob IDs and SDK-backed build for real ads (see below) |

> **Important:** installing a new APK is required for app-side changes. Companion plugin `1.1.4` is required for social login and working bridge SSO; private bridge plugin `0.1.1` on `gistwheel.com` is required for messages. Older versions keep the old behaviour.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`), Gistwheel APIs (`/wp-json/buddynext/v1/*`) and private bridge (`/wp-json/gistwheel-bridge/v1/*`) |
| Companion plugin | Private repository `Ozconsultz/mediamack-mobile-plugin`, installed as `wp-content/plugins/mediamack-mobile/` |
| Mobile bridge plugin | Private repository `Ozconsultz/gistwheel-mobile-bridge`, installed as `wp-content/plugins/gistwheel-mobile-bridge/` |
| Capability detection | Public `/wp-json/` index plus `/mediamack/v1/config` when the companion plugin is active |
| Auth | Mediamack bearer tokens, WordPress Application Passwords, bridge SSO tokens, server-side OTP and OAuth exchange |
| Token storage | `expo-secure-store`; bridge tokens are stored separately from plugin tokens |
| Offline | TanStack Query cache and app state persisted with MMKV (7-day cache) |
| Lists | `@shopify/flash-list` for feed, search, saved, reviews, messages and notification lists |
| Article rendering | Sanitized WordPress HTML rendered with `react-native-render-html`; no WebView is used anywhere in the app |
| Ads | Native `AdSlot` placeholders plus remote configuration; no AdSense or WebView ad embeds |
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
npx eas-cli init
npx eas-cli build --platform android --profile development
```

Point the app at another WordPress site by changing `extra.apiBaseUrl` in `app.json`.

Optional build-time handoff values (the app also reads these from server config when available):

```bash
EXPO_PUBLIC_PASSKEY_URL=https://mediamack.gistwheel.com/...passkey-start
EXPO_PUBLIC_TELEGRAM_AUTH_URL=https://mediamack.gistwheel.com/...telegram-start
```

Google and LinkedIn must **not** be given `mediamack://auth`. The companion plugin sends the website's existing registered callback (`/?gwr_oauth=google` or `/?gwr_oauth=linkedin`) and then redirects to `mediamack://auth?...` with the session. Provider secrets and `BRIDGE_SECRET` must stay on the server.

## WordPress setup

### 1. Companion plugin (required for v1.3.0 features)

1. Download `mediamack-mobile-plugin-1.1.4.zip` from the private `Ozconsultz/mediamack-mobile-plugin` releases page.
2. Upload it via **Plugins → Add New → Upload Plugin** and activate **Mediamack Mobile**.
3. Open **Settings → Mediamack Mobile**. The **Quick setup** table shows Ready / Action needed for email codes, Google, LinkedIn, bridge, reviews and ads.
4. Enable **Anyone can register** under **Settings → General** if new users should be created by OTP or social sign-in.
5. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns `features`, `auth` and `ads`.

The plugin reads social credentials from the same sources the site already uses: `GWR_GOOGLE_CLIENT_ID`, `GWR_GOOGLE_CLIENT_SECRET`, `GWR_LINKEDIN_CLIENT_ID`, `GWR_LINKEDIN_CLIENT_SECRET`, and the `gwr_social_auth_config` filter. It builds an authorization URL with the callback URL already registered by Reviews Pro, so normal website social login is untouched. Secrets are never returned to the app.

Email OTP delegates to the existing Reviews Pro email login when `GWR_Email_Login` is available, so the site’s own email template, challenge expiry and registration policy are reused. The companion endpoint wraps that browser flow in REST and returns a normal Mediamack token session.

### 2. Private bridge plugin (required for messages)

1. Download `gistwheel-mobile-bridge-0.1.1.zip` from `Ozconsultz/gistwheel-mobile-bridge` releases and upload it via **Plugins → Add New → Upload Plugin** on **gistwheel.com**.
2. Activate it and add `define('BRIDGE_SECRET', '...');` to that site's `wp-config.php` with the same long random value used on Mediamack, or generate the database fallback secret in the bridge settings page.
3. Confirm `https://gistwheel.com/wp-json/gistwheel-bridge/v1/config` reports `auth.secretConfigured: true`.
4. Add a GitHub token with read access to the private bridge repository in **Settings → Gistwheel Bridge** so WP Admin can check private updates.

After a user signs in, the app calls `/mediamack/v1/auth/bridge-token`. The companion plugin signs an SSO payload server-side and POSTs it to `/wp-json/gistwheel-bridge/v1/auth/sso-exchange` on the configured Gistwheel site (`GISTWHEEL_SITE_URL` or **Settings → Mediamack Mobile → Gistwheel bridge site URL**; default `https://gistwheel.com`). The bridge token is stored separately and sent as `X-Gistwheel-Bridge-Token`; it does not replace the Mediamack bearer token. The bridge never writes to BuddyNext, Jetonomy or WPMediaVerse tables.

### Companion REST endpoints used by v1.3.0

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/mediamack/v1/config` | Feature flags, OAuth client IDs, handoff URLs and ad config |
| `POST` | `/mediamack/v1/auth/otp/request` | Send a six-digit email code |
| `POST` | `/mediamack/v1/auth/otp/verify` | Verify the code and return a plugin session |
| `POST` | `/mediamack/v1/auth/social-start` | Create a server-managed OAuth request using the site's registered callback |
| `POST` | `/mediamack/v1/auth/social-exchange` | Legacy direct code exchange for older app builds |
| `POST` | `/mediamack/v1/auth/bridge-token` | Upgrade a plugin session with a bridge token |
| `GET` | `/mediamack/v1/app/reviews/{id}` | Full review with criteria, media and aggregate rating |

Bridge message routes on `https://gistwheel.com/wp-json`: `GET /gistwheel-bridge/v1/messages/threads`, `GET /gistwheel-bridge/v1/messages/threads/{id}`, `POST /gistwheel-bridge/v1/messages/send`.

## Ad setup guide

The APK currently reserves native ad slots and reads remote ad configuration. Real ad rendering requires adding the AdMob SDK to a signed build; unit IDs alone cannot activate a placeholder.

1. Create an AdMob app and an Android app in [AdMob](https://apps.admob.com/). Copy the **App ID** (`ca-app-pub-...~...`).
2. Create a Banner, Native and/or Interstitial ad unit and copy each **Ad unit ID** (`ca-app-pub-.../...`).
3. In WordPress, open **Settings → Mediamack Mobile → Quick setup → Ad spaces**, tick **Send ad configuration to the app**, and paste the app ID and unit IDs. Save.
4. Add the AdMob app ID to the Expo native config and install the SDK before building:

   ```bash
   npx expo install react-native-google-mobile-ads
   ```

   Then add the plugin entry to `app.json`:

   ```json
   ["react-native-google-mobile-ads", { "androidAppId": "ca-app-pub-REPLACE~REPLACE" }]
   ```

5. Replace the placeholder body of `src/components/AdSlot.tsx` with `BannerAd` (or `NativeAdView`) using `capabilities.config.ads.bannerId` / `nativeId`, then build and publish a new APK. Keep `ads.enabled` as the runtime switch.
6. Confirm `GET /wp-json/mediamack/v1/config` shows `ads.enabled: true` and the expected IDs. In the app, **Settings → Ad spaces** should change from the setup message to the configured message.

Test ads must use Google’s published test ad unit IDs during development. Do not put AdMob app IDs or unit IDs in the public app repository.

## Push notification credentials

Push notifications are only registered when the companion plugin is detected. Expo Push Service also requires an EAS project (`eas init`), and EAS manages Android/FCM credentials for cloud builds. After enabling the plugin and building with a real EAS project id, verify that publishing a post delivers a notification. The existing OneSignal web-push plugin on the site is untouched.

## Releasing an APK

1. Bump `version` and `android.versionCode` in `app.json` (v1.3.0 uses `versionCode: 7`).
2. Run `npx tsc --noEmit` and `npx expo export --platform android --output-dir dist`.
3. Commit and push a tag: `git tag v1.3.0 && git push origin v1.3.0`.
4. `build-apk.yml` builds a signed APK with EAS and attaches it to the GitHub release.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/settings/access-tokens`; add it as the GitHub repository secret. Never paste it in chat or commits.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and downloads the signed APK in the background by default. The user can turn this off in **Settings → Automatic updates**. When a download is ready, the app opens an install prompt; Android requires the final confirmation for sideloaded APKs. If installation is not possible, the user is sent to the release page.

## Verification checklist

After installing the new plugin and APK, check these in order:

1. `/wp-json/mediamack/v1/config` includes `features.otp`, `auth.google.clientId`, `features.messages` and `ads`.
2. Login shows **Sign in with a one-time code** when OTP is enabled, and social buttons reflect the site’s configured providers.
3. **Gistwheel** tab shows the article carousel; tapping a card opens the native article screen.
4. A review tap opens a screen with **Feature ratings**, not just the short card.
5. **Profile → Messages** is present and loads conversations after sign-in (requires bridge).
6. **Settings → Ad spaces** reflects the remote ad configuration.

## Useful commands

```bash
npm run start       # Metro dev server
npm run android     # run on a connected device/emulator
npx tsc --noEmit    # typecheck (same as CI)
npx expo export --platform android --output-dir dist
npx eas-cli build --platform android --profile production
```

## Notes

- Article bodies are sanitized and rendered as native views with `react-native-render-html`; no WebView is used anywhere in the app.
- All five tabs and detail screens share `AppHeader`; avatars use `expo-image`, and lists use `FlashList`.
- External websites open in the platform browser through the native `/web` handoff screen.
- Bookmarks, notification history and the query cache are stored in MMKV; tokens stay in the secure keystore.
- Ad slots are native placeholders until the AdMob SDK and IDs are added as described above; no AdSense scripts are embedded.
