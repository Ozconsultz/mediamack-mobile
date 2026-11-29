# Mediamack for Android

![Mediamack banner](assets/banner.png)

A WebView-free native Expo/React Native client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). Version **1.4.3** adds editorial/community review parity, validated native article routing, repaired Gistwheel message content, and a substantially smaller ARM-only APK. Google/LinkedIn sign-in continues to reuse the website's already-registered OAuth callback, and bridge SSO tokens remain signed and stored separately.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## What is actually in v1.4.3

| Feature | Where to see it | What must be live |
| --- | --- | --- |
| Native Gistwheel articles | **Gistwheel** tab → article/discussion cards; a card opens `/gistwheel/article/[id]` only after its WordPress post ID or slug validates | Public `https://gistwheel.com/wp-json/wp/v2/posts`; genuine discussions still open externally |
| Full review parity | Tap any review in **Reviews** or on a post → `/review/[id]` with editorial verdict, At a Glance, breakdown, PROS/CONS, FAQ, community score, verification badges, requested-by, follow/report and correct criteria scale | Companion plugin `1.4.0+` and Reviews Pro active; older responses degrade gracefully |
| Native review form | **Write a review** shows server-defined criteria and submits location, proof URL and media IDs | Companion plugin `1.4.0+` for `/mediamack/v1/app/review-form` |
| Messages | **Profile → Your account → Messages** → `/messages` and `/messages/[id]` | Bridge plugin `0.2.0` on `gistwheel.com`, `BRIDGE_SECRET` configured on Mediamack, and user signed in |
| Email OTP | **Login → Sign in with a one-time code** | Companion plugin `1.1.4+`; reuses Reviews Pro email login when available |
| Google / LinkedIn | **Login** provider buttons | Companion plugin `1.1.4+`; site credentials already used by Reviews Pro. No provider app registration change is needed |
| Passkey / Telegram | **Login** handoff buttons | Handoff URL in companion plugin settings or build-time env values; hidden when unavailable |
| Server-driven config | Login buttons, feature flags and capability detection come from `/mediamack/v1/config` | Companion plugin `1.1.0+` |
| Ads | No ad rendering; no AdMob SDK and no ad crash surface | Ads are disabled at runtime; no action needed |

> **Important:** installing a new APK is required for app-side changes. Companion plugin `1.4.0` is required for review parity and the native review form; private bridge plugin `0.2.0` on `gistwheel.com` is required for repaired message content. Older versions keep the old behaviour.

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
| Article rendering | Sanitized WordPress HTML and a limited Markdown subset rendered with `react-native-render-html`; no WebView is used anywhere in the app |
| Ads | Disabled; no AdMob/AdSense SDK, no ad components and no WebView ad embeds |
| Push | `expo-notifications` + Expo Push Service; registration requires the companion plugin |
| Media | `expo-image-picker` → WordPress media library; gated by upload permission |
| Builds | EAS Build, GitHub Actions, signed ARM-only APK attached to each GitHub release |

## Local setup

```bash
npm install
npm start
```

Use Expo Go for UI work. Native modules (biometrics, notifications, photo picker, APK install) need a development build:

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

### 1. Companion plugin (required for v1.4.3 features)

1. Download `mediamack-mobile-plugin-1.4.0.zip` from the `Ozconsultz/mediamack-mobile-plugin` releases page.
2. Upload it via **Plugins → Add New → Upload Plugin** and activate **Mediamack Mobile**.
3. Open **Settings → Mediamack Mobile**. The **Quick setup** table shows Ready / Action needed for email codes, Google, LinkedIn, bridge, reviews and ads.
4. Enable **Anyone can register** under **Settings → General** if new users should be created by OTP or social sign-in.
5. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns `features`, `auth` and `ads`.

The plugin reads social credentials from the same sources the site already uses: `GWR_GOOGLE_CLIENT_ID`, `GWR_GOOGLE_CLIENT_SECRET`, `GWR_LINKEDIN_CLIENT_ID`, `GWR_LINKEDIN_CLIENT_SECRET`, and the `gwr_social_auth_config` filter. It builds an authorization URL with the callback URL already registered by Reviews Pro, so normal website social login is untouched. Secrets are never returned to the app.

Email OTP delegates to the existing Reviews Pro email login when `GWR_Email_Login` is available, so the site’s own email template, challenge expiry and registration policy are reused. The companion endpoint wraps that browser flow in REST and returns a normal Mediamack token session.

### 2. Private bridge plugin (required for messages)

1. Download `gistwheel-mobile-bridge-0.2.0.zip` from `Ozconsultz/gistwheel-mobile-bridge` releases and upload it via **Plugins → Add New → Upload Plugin** on **gistwheel.com**.
2. Activate it and add `define('BRIDGE_SECRET', '...');` to that site's `wp-config.php` with the same long random value used on Mediamack, or generate the database fallback secret in the bridge settings page.
3. Confirm `https://gistwheel.com/wp-json/gistwheel-bridge/v1/config` reports `auth.secretConfigured: true`.
4. Add a GitHub token with read access to the private bridge repository in **Settings → Gistwheel Bridge** so WP Admin can check private updates.

After a user signs in, the app calls `/mediamack/v1/auth/bridge-token`. The companion plugin signs an SSO payload server-side and POSTs it to `/wp-json/gistwheel-bridge/v1/auth/sso-exchange` on the configured Gistwheel site (`GISTWHEEL_SITE_URL` or **Settings → Mediamack Mobile → Gistwheel bridge site URL**; default `https://gistwheel.com`). The bridge token is stored separately and sent as `X-Gistwheel-Bridge-Token`; it does not replace the Mediamack bearer token. The bridge never writes to BuddyNext, Jetonomy or WPMediaVerse tables.

### Companion REST endpoints used by v1.4.3

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/mediamack/v1/config` | Feature flags, OAuth client IDs and handoff URLs |
| `POST` | `/mediamack/v1/auth/otp/request` | Send a six-digit email code |
| `POST` | `/mediamack/v1/auth/otp/verify` | Verify the code and return a plugin session |
| `POST` | `/mediamack/v1/auth/social-start` | Create a server-managed OAuth request using the site's registered callback |
| `POST` | `/mediamack/v1/auth/social-exchange` | Legacy direct code exchange for older app builds |
| `POST` | `/mediamack/v1/auth/bridge-token` | Upgrade a plugin session with a bridge token |
| `GET` | `/mediamack/v1/app/reviews` | Review feed with compact editorial/community parity fields |
| `GET` | `/mediamack/v1/app/reviews/{id}` | Full editorial/community review parity payload |
| `GET` | `/mediamack/v1/app/review-form` | Server-defined criteria and optional review fields |
| `GET` | `/mediamack/v1/app/viewer-state` | Follow/report state for a post or review |
| `POST` | `/mediamack/v1/app/follow` | Follow or unfollow an item, topic or member |
| `POST` | `/mediamack/v1/app/reports` | Submit a report |
| `GET` | `/mediamack/v1/app/reports` | Current user's reports |

Bridge message routes on `https://gistwheel.com/wp-json`: `GET /gistwheel-bridge/v1/messages/threads`, `GET /gistwheel-bridge/v1/messages/threads/{id}`, `POST /gistwheel-bridge/v1/messages/send`. Threads and messages include non-sensitive `upstreamStatus`/`mappedUserId` diagnostics.

## Ads

Ads are disabled in v1.4.3. The AdMob SDK and ad-native module were removed after they caused startup crashes; `AdSlot` is intentionally a no-op and no AdSense/WebView scripts are embedded. Adding ad unit IDs alone does not enable ads. If real ads are introduced later, add `react-native-google-mobile-ads` in a dedicated release with test IDs and a full stability pass; never put provider IDs or secrets in this repository.

## Push notification credentials

Push notifications are only registered when the companion plugin is detected. Expo Push Service also requires an EAS project (`eas init`), and EAS manages Android/FCM credentials for cloud builds. After enabling the plugin and building with a real EAS project id, verify that publishing a post delivers a notification. The existing OneSignal web-push plugin on the site is untouched.

## Releasing an APK

1. Bump `version` in `app.json` and `package.json`, and increment `android.versionCode` in `app.json` (v1.4.3 uses `versionCode: 11`).
2. Run `npx tsc --noEmit` and `npx expo export --platform android --output-dir dist`.
3. Commit and push a tag: `git tag v1.4.3 && git push origin v1.4.3`.
4. `build-apk.yml` builds a signed ARM-only APK with EAS and attaches it to the GitHub release.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/settings/access-tokens`; add it as the GitHub repository secret. Never paste it in chat or commits.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and downloads the signed APK in the background by default. The user can turn this off in **Settings → Automatic updates**. When a download is ready, the app opens an install prompt; Android requires the final confirmation for sideloaded APKs. If installation is not possible, the user is sent to the release page.

## Verification checklist

After installing the new plugin and APK, check these in order:

1. `/wp-json/mediamack/v1/config` reports the expected feature flags and `/gistwheel-bridge/v1/config` reports version `0.2.0`.
2. Login shows **Sign in with a one-time code** when OTP is enabled, and social buttons reflect the site’s configured providers.
3. **Gistwheel** tab opens validated WordPress posts natively and keeps genuine discussions external.
4. A review tap opens editorial verdict, At a Glance, breakdown, PROS/CONS, FAQ, community score and verification; criteria show `/5`, not `/1`.
5. The native review form loads server-defined criteria and accepts proof/location/media fields.
6. **Profile → Messages** shows non-empty message bubbles and correct sender sides after sign-in.

## Useful commands

```bash
npm run start       # Metro dev server
npm run android     # run on a connected device/emulator
npx tsc --noEmit    # typecheck (same as CI)
npx expo export --platform android --output-dir dist
npx eas-cli build --platform android --profile production
```

## Notes

- Article bodies are sanitized, receive a limited Markdown pass where needed, and render as native views with `react-native-render-html`; no WebView is used anywhere in the app.
- All five tabs and detail screens share `AppHeader`; avatars use `expo-image`, and lists use `FlashList`.
- External websites open in the platform browser through the native `/web` handoff screen.
- Bookmarks, notification history and the query cache are stored in MMKV; tokens stay in the secure keystore.
- Ads are disabled; no ad slots, ad SDKs or ad scripts are bundled in this release.
