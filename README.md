# Mediamack for Android

![Mediamack banner](assets/banner.png)

A WebView-free native Expo/React Native client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). Version **1.4.9** follows up v1.4.8 with an opt-in, no-key AI writing assist for public content drafts. It is off by default, never applies to private messages, and carries an explicit disclosure that prompts go to a public service and may be cached. Google/LinkedIn sign-in continues to reuse the website's already-registered OAuth callback, and bridge SSO tokens remain signed and stored separately.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## v1.4.9 changelog

- Added an **optional** “AI writing assist” setting, off by default. When enabled, “AI write” buttons appear only on public content drafts: community topic titles/tags/bodies, topic replies, review headlines/bodies/pros/cons, review-request item names, free-text request fields, and the optional request note.
- Private messages are deliberately excluded: no AI button, prompt, or text is ever sent from the Messages screens.
- Uses Pollinations' free anonymous text endpoint with no API key and the `openai-fast` model. It is best effort, rate limited to roughly one request per 45 seconds, and may cache prompts publicly; the app shows a disclosure before enabling and clear errors for limits/timeouts.
- AI buttons stay hidden for URL/image/option-based request fields, and generated drafts respect existing input limits.
- No server changes: companion `1.5.2` and bridge `0.4.1` remain compatible. Older servers still degrade gracefully.

## v1.4.8 changelog

- Fixed the remaining `CANNOT READ PROPERTY 'LENGTH' OF UNDEFINED` crash in Messages: stale persisted TanStack Query entries are now validated on restore, malformed infinite-query payloads are discarded, and the query cache buster is advanced so pre-1.4.8 caches cannot reach the observer.
- Hardened every infinite-query `getNextPageParam` callback against missing page objects, and made Gistwheel feed flattening array-safe.
- Normalized persisted JSON/drafts so a stored `null` can no longer break preferences or composer restore.
- No server changes: companion `1.5.2` and bridge `0.4.1` remain compatible. Older servers still degrade gracefully.

## v1.4.7 changelog

- Hardened every user-facing list and card against malformed/persisted arrays so a missing `length` property cannot crash Messages, Reviews, Home, search or community screens; bad rows are skipped instead.
- Message and community reply normalizers now accept more display-name fields (including `display_name`, `username`, `user_nicename`, first/last name and string authors) with safe fallbacks.
- Added local draft autosave for messages, replies, topic creation and review writing; drafts are MMKV-local, cleared after a successful submit, and never stored with credentials.
- Added saved review filters and a remembered review-request schema chip, plus quick writing prompts that work fully offline with no API key.
- Added native Share to discussion topics; existing article and review share actions remain unchanged.
- No server changes: companion `1.5.2` and bridge `0.4.1` remain compatible. Older servers still degrade gracefully.

## v1.4.6 changelog

- Hardened message lists and threads so missing or malformed upstream rows cannot crash the view with `length` errors; malformed thread rows are skipped instead.
- **REQUEST A REVIEW** now loads the selected schema's own item-detail fields from the companion plugin and submits them with their exact case-sensitive names. Older servers still get the previous generic note/reference form.
- Native topic posting and replies now go through the bridge's CAPTCHA-free Jetonomy Abilities path, so "security checks failed" no longer blocks app users. Normal Jetonomy permissions and rate limits still apply.
- Requires companion plugin **1.5.2** and private bridge plugin **0.4.1** for these fixes. Older servers degrade gracefully; all new parity fields are optional.

## v1.4.5 changelog

- Native topic composer now offers only spaces where the viewer can actually post, accepts comma-separated tags, and omits invalid top-level `parent_id` values.
- Topic voting uses the explicit DELETE unvote contract, preserves signed vote scores, and exposes the viewer's current vote for correct up/down highlighting.
- Added a native **REQUEST A REVIEW** flow and a public, sanitized request board; normal app users are never granted moderator capabilities.
- Homepage chips now prefer the complete, case-sensitive `schemaCategories` list instead of the eight-item `schemaCards` preview.
- Messages gained local search, pull-to-refresh, older-message paging, date dividers, timestamps, grouped bubbles, keyboard avoidance, auto-scroll and optimistic pending sends.
- Replaced user-facing vendor names with **Community spaces**, **Community discussions** and **Community topics**.
- Requires companion plugin **1.5.1** and private bridge plugin **0.4.0** for the new server features. Older servers degrade gracefully; all new parity fields are optional.

## v1.4.4 changelog

- Fixed transient login-mode flipping: successful capability detection is cached in MMKV, failed checks retain the last known good result, and Application Password fields only appear after an explicit successful plugin-free detection.
- Added native Gistwheel topic resolution, space topics, replies, voting, `START A TOPIC`, BuddyNext spaces and website actions. Valid WordPress articles still open natively; non-topic links keep the platform-browser fallback.
- Added homepage category chips from the site's case-sensitive schema categories and top reviewer/requester cards from the companion plugin.
- Added message deep links and cold-start tap routing, plus an OS notification settings shortcut. Server-to-server relay notifications now cover all private messages, including messages sent on the website.
- Hardened external URLs: only absolute plain `http(s)` links open in the platform browser; custom schemes, relative URLs, control characters and userinfo URLs are rejected.
- Requires companion plugin **1.5.0** and private bridge plugin **0.3.0** for the new server features. Older servers degrade gracefully; all new parity fields are optional.

## What is actually in v1.4.9

| Feature | Where to see it | What must be live |
| --- | --- | --- |
| Native Gistwheel topics | **Gistwheel** tab → validated discussion card → `/community/topic/[id]`; **START A TOPIC** and **Community spaces** actions | Private bridge `0.4.1` on `gistwheel.com`; bridge token available after sign-in |
| Native Gistwheel articles | **Gistwheel** tab → article/discussion cards; a card opens `/gistwheel/article/[id]` only after its WordPress post ID or slug validates | Public `https://gistwheel.com/wp-json/wp/v2/posts`; genuine non-topic discussions still open externally |
| Full review parity | Tap any review in **Reviews** or on a post → `/review/[id]` with editorial verdict, At a Glance, breakdown, PROS/CONS, FAQ, community score, verification badges, requested-by, follow/report and correct criteria scale | Companion plugin `1.4.0+` and Reviews Pro active; older responses degrade gracefully |
| Schema homepage | **Home** chips (e.g. `Article`, `Book`, `MusicRecording`, `SoftwareApplication`) and top reviewer/requester cards | Companion plugin `1.5.1+` for the complete case-sensitive `schemaCategories`, `schemaCards` and `/app/community-leaders`; falls back to the existing feed |
| Native review form | **Write a review** shows server-defined criteria and submits location, proof URL and media IDs | Companion plugin `1.4.0+` for `/mediamack/v1/app/review-form` |
| Review requests | **Reviews → REQUEST A REVIEW** and **View review requests**; fields change with the chosen schema | Companion plugin `1.5.2` for `GET /mediamack/v1/app/review-request-fields`, `POST /mediamack/v1/app/request-review` and richer public `GET /mediamack/v1/app/request-transparency` |
| Messages and push | **Profile → Your account → Messages** → `/messages` and `/messages/[id]`; search, paging and grouped bubbles; tapping a message notification opens the thread | Companion `1.5.2` with `BRIDGE_SECRET` and bridge `0.4.1` on `gistwheel.com` with the same secret; signed relay target configured on Gistwheel |
| Email OTP | **Login → Sign in with a one-time code** | Companion plugin `1.1.4+`; reuses Reviews Pro email login when available |
| Google / LinkedIn | **Login** provider buttons | Companion plugin `1.1.4+`; site credentials already used by Reviews Pro. No provider app registration change is needed |
| Passkey / Telegram | **Login** handoff buttons | Handoff URL in companion plugin settings or build-time env values; hidden when unavailable |
| Server-driven config | Login buttons, feature flags and capability detection come from `/mediamack/v1/config` | Companion plugin `1.1.0+`; failed checks keep the last successful capabilities |
| AI writing assist | **Settings → AI writing assist**, then “AI write” in public topic/review/request composers | Opt-in only; no API key; Pollinations' public anonymous endpoint; never used in Messages |
| Ads | No ad rendering; no AdMob SDK and no ad crash surface | Ads are disabled at runtime; no action needed |

> **Important:** installing a new APK is required for app-side changes. Companion plugin `1.5.2` is required for schema-specific review request fields, review requests, complete schema chips and signed push relay; private bridge plugin `0.4.1` on `gistwheel.com` is required for native topic post/reply, votes and all-message push. Older versions keep the old behaviour.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`), Gistwheel APIs (`/wp-json/buddynext/v1/*`) and private bridge (`/wp-json/gistwheel-bridge/v1/*`) |
| Companion plugin | Public repository `Ozconsultz/mediamack-mobile-plugin`, installed as `wp-content/plugins/mediamack-mobile/` |
| Mobile bridge plugin | Private repository `Ozconsultz/gistwheel-mobile-bridge`, installed as `wp-content/plugins/gistwheel-mobile-bridge/` |
| Capability detection | Public `/wp-json/` index plus `/mediamack/v1/config` when the companion plugin is active; successful results are cached so transient failures cannot change login mode |
| Auth | Mediamack bearer tokens, WordPress Application Passwords, bridge SSO tokens, server-side OTP and OAuth exchange |
| Token storage | `expo-secure-store`; bridge tokens are stored separately from plugin tokens |
| Offline | TanStack Query cache and app state persisted with MMKV (7-day cache) |
| Lists | `@shopify/flash-list` for feed, search, saved, reviews, messages and notification lists |
| Article rendering | Sanitized WordPress HTML and a limited Markdown subset rendered with `react-native-render-html`; no WebView is used anywhere in the app |
| Ads | Disabled; no AdMob/AdSense SDK, no ad components and no WebView ad embeds |
| Push | `expo-notifications` + Expo Push Service; registration requires the companion plugin |
| Media | `expo-image-picker` → WordPress media library; gated by upload permission |
| Builds | EAS local builds on GitHub Actions, signed ARM-only APK attached to each GitHub release |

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

### 1. Companion plugin (required for v1.4.4 features)

1. Download `mediamack-mobile-plugin-1.5.0.zip` from the public `Ozconsultz/mediamack-mobile-plugin` releases page.
2. Upload it via **Plugins → Add New → Upload Plugin** and activate **Mediamack Mobile**.
3. Open **Settings → Mediamack Mobile**. The **Quick setup** table shows Ready / Action needed for email codes, Google, LinkedIn, bridge, reviews, push and ads.
4. Enable **Anyone can register** under **Settings → General** if new users should be created by OTP or social sign-in.
5. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns `features.push: true`, schema categories/cards, `auth` and `ads`.

The plugin reads social credentials from the same sources the site already uses: `GWR_GOOGLE_CLIENT_ID`, `GWR_GOOGLE_CLIENT_SECRET`, `GWR_LINKEDIN_CLIENT_ID`, `GWR_LINKEDIN_CLIENT_SECRET`, and the `gwr_social_auth_config` filter. It builds an authorization URL with the callback URL already registered by Reviews Pro, so normal website social login is untouched. Secrets are never returned to the app.

Email OTP delegates to the existing Reviews Pro email login when `GWR_Email_Login` is available, so the site’s own email template, challenge expiry and registration policy are reused. The companion endpoint wraps that browser flow in REST and returns a normal Mediamack token session.

### 2. Private bridge plugin (required for messages and native topics)

1. Download `gistwheel-mobile-bridge-0.3.0.zip` from `Ozconsultz/gistwheel-mobile-bridge` releases and upload it via **Plugins → Add New → Upload Plugin** on **gistwheel.com**.
2. Add `define('BRIDGE_SECRET', '...');` to that site's `wp-config.php` with the same long random constant used on Mediamack. Bridge readiness is based on this constant alone; no database fallback is used for push.
3. In **Settings → Gistwheel Bridge**, set the Mediamack site URL used for signed push relay (default `https://mediamack.gistwheel.com`).
4. Confirm `https://gistwheel.com/wp-json/gistwheel-bridge/v1/config` reports `auth.secretConfigured: true` and `features.push: true`.
5. Add a GitHub token with read access to the private bridge repository in **Settings → Gistwheel Bridge** so WP Admin can check private updates.

After a user signs in, the app calls `/mediamack/v1/auth/bridge-token`. The companion plugin signs an SSO payload server-side and POSTs it to `/wp-json/gistwheel-bridge/v1/auth/sso-exchange` on the configured Gistwheel site (`GISTWHEEL_SITE_URL` or **Settings → Mediamack Mobile → Gistwheel bridge site URL**; default `https://gistwheel.com`). The bridge token is stored separately and sent as `X-Gistwheel-Bridge-Token`; it does not replace the Mediamack bearer token. The bridge never writes to BuddyNext, Jetonomy or WPMediaVerse tables.

### Companion REST endpoints used by v1.4.4

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/mediamack/v1/config` | Feature flags, OAuth client IDs and handoff URLs |
| `POST` | `/mediamack/v1/auth/otp/request` | Send a six-digit email code |
| `POST` | `/mediamack/v1/auth/otp/verify` | Verify the code and return a plugin session |
| `POST` | `/mediamack/v1/auth/social-start` | Create a server-managed OAuth request using the site's registered callback |
| `POST` | `/mediamack/v1/auth/social-exchange` | Legacy direct code exchange for older app builds |
| `POST` | `/mediamack/v1/auth/bridge-token` | Upgrade a plugin session with a bridge token |
| `GET` | `/mediamack/v1/app/reviews` | Review feed with compact editorial/community parity fields and optional `schema` filter |
| `GET` | `/mediamack/v1/app/community-leaders` | Top reviewers and requesters for homepage cards |
| `GET` | `/mediamack/v1/app/reviews/{id}` | Full editorial/community review parity payload |
| `GET` | `/mediamack/v1/app/review-form` | Server-defined criteria and optional review fields |
| `GET` | `/mediamack/v1/app/viewer-state` | Follow/report state for a post or review |
| `POST` | `/mediamack/v1/app/follow` | Follow or unfollow an item, topic or member |
| `POST` | `/mediamack/v1/app/reports` | Submit a report |
| `GET` | `/mediamack/v1/app/reports` | Current user's reports |

Companion `POST /mediamack/v1/push/relay` is a signed server-to-server endpoint used by the Gistwheel bridge; the app never calls it and no push tokens or secrets cross sites.

Bridge routes on `https://gistwheel.com/wp-json`: `GET /gistwheel-bridge/v1/messages/threads`, `GET /gistwheel-bridge/v1/messages/threads/{id}`, `POST /gistwheel-bridge/v1/messages/send`, `POST /gistwheel-bridge/v1/topics/resolve`, `GET /gistwheel-bridge/v1/topics/{id}/replies`, plus the existing spaces, topics, reply and vote routes. Threads and messages include non-sensitive `upstreamStatus`/`mappedUserId` diagnostics.

## Ads

Ads are disabled in current releases. The AdMob SDK and ad-native module were removed after they caused startup crashes; `AdSlot` is intentionally a no-op and no AdSense/WebView scripts are embedded. Adding ad unit IDs alone does not enable ads. If real ads are introduced later, add `react-native-google-mobile-ads` in a dedicated release with test IDs and a full stability pass; never put provider IDs or secrets in this repository.

## Push notification credentials

Push notifications are only registered when the companion plugin is detected. Expo Push Service also requires an EAS project (`eas init`), and EAS manages Android/FCM credentials for both cloud and local builds. Tokens stay on Mediamack; the Gistwheel bridge sends signed server-to-server relay requests to `/mediamack/v1/push/relay`, which targets the linked user's Expo token. The `mvs_message_sent` hook covers every new private message, including messages sent from the website. Verify both publish notifications and cross-site message notifications on a physical device. The existing OneSignal web-push plugin on the site is untouched.

## Releasing an APK

1. Bump `version` in `app.json` and `package.json`, and increment `android.versionCode` in `app.json` (v1.4.9 uses `versionCode: 17`).
2. Run `npx tsc --noEmit` and `npx expo export --platform android --output-dir dist`.
3. Commit and push a tag: `git tag v1.4.9 && git push origin v1.4.9`.
4. `build-apk.yml` builds a signed ARM-only APK locally on GitHub Actions with EAS-managed credentials and attaches it to the GitHub release.
5. If a tag already exists but the release asset is missing, run the workflow manually from `main`; it reads the version from `package.json` and attaches the APK to the matching release tag.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/settings/access-tokens`; add it as the GitHub repository secret. Never paste it in chat or commits.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling. The website theme's APK download link is edited manually; this repository does not change the theme.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and downloads the signed APK in the background by default. The user can turn this off in **Settings → Automatic updates**. When a download is ready, the app opens an install prompt; Android requires the final confirmation for sideloaded APKs. If installation is not possible, the user is sent to the release page.

## Verification checklist

After installing the new plugin and APK, check these in order:

1. `/wp-json/mediamack/v1/config` reports the full schema category list and `features.push: true`; `/gistwheel-bridge/v1/config` reports version `0.4.1` and `features.push: true`.
2. Login does not briefly flip to an Application Password form during detection; a failed check keeps token mode and offers **Retry site check**.
3. **Gistwheel** tab opens validated WordPress posts natively, validated community topics in `/community/topic/[id]`, and keeps other discussions external. **START A TOPIC** offers only postable **Community spaces**; replies and up/down votes persist after sign-in.
4. **Home** shows the complete schema chip list and top reviewer/requester cards, and selecting a case-sensitive schema filters the review feed.
5. A review tap opens editorial verdict, At a Glance, breakdown, PROS/CONS, FAQ, community score and verification; criteria show `/5`, not `/1`.
6. The native review form loads server-defined criteria and accepts proof/location/media fields.
7. **Reviews → REQUEST A REVIEW** changes its item-detail fields with the selected schema, submits exact case-sensitive field names, and **View review requests** shows the public sanitized board without moderator access.
8. **START A TOPIC** and **Reply** post successfully on Gistwheel without a browser CAPTCHA challenge; normal Jetonomy permissions still apply.
9. **Profile → Messages** shows searchable, paged conversations with date dividers and grouped bubbles; opening any thread renders without a `length` crash, and optimistic sends settle into the server copy.
10. Tapping a message notification opens the right thread, and a message sent from the website also delivers an app push notification when the recipient has a linked Mediamack account.
11. Private messages and community replies show the sender's display name with a safe fallback; a missing name field does not crash the thread.
12. Leaving and returning to a message, reply, topic or review composer restores the local draft; a successful submit clears it.
13. Reviews remember the All/Editorial/Community filter, **REQUEST A REVIEW** remembers the last schema, and **Share** on a discussion opens the native share sheet.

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
- Quick writing prompts are local, offline templates. No "free no-key LLM" endpoint is bundled: public no-key AI APIs are unreliable/rate-limited and can leak user text to third parties, while reputable hosted models require a server-side key.
