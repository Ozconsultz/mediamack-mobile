# Mediamack for Android

![Mediamack banner](assets/banner.png)

A native Expo/React Native client for [mediamack.gistwheel.com](https://mediamack.gistwheel.com). Version **1.8.4** adds an unread-message shortcut on Home and date/source grouping with unread filtering in the notifications inbox. It retains native notification destinations, foreground messaging refresh and scoped in-app Tawk chat. Push still depends on valid Expo/Firebase credentials and a working server-side receipt runner. AI remains opt-in, never applies to private messages, and users can bring their own OpenRouter, Gemini or Hugging Face key stored in Android Keystore. Google/LinkedIn sign-in continues to reuse the website's already-registered OAuth callback, and bridge SSO tokens remain signed and stored separately.

## v1.8.4 changelog

- **Home messages shortcut:** the top bar shows a chat icon with unread-message count, and a View all messages shortcut opens the in-app inbox.
- **Notification organization:** filter all or unread notifications and group them by date or user-facing source. Notifications are marked read individually when opened.

## v1.8.2 changelog

- **Message relay fallback:** bridge message events with valid recipients are no longer discarded solely because a message or conversation ID is missing. Notifications route to the inbox when no conversation ID is available.
- **Actionable relay errors:** the companion reports the safe Expo rejection code through the signed bridge response, distinguishing missing account tokens from Expo ticket errors.
- **Receipt scheduling diagnostics:** counts tickets with receipt IDs, missing receipt IDs, and scheduling failures. When built-in WP-Cron is disabled, configure a system cron to call `wp-cron.php`; Expo acceptance alone does not confirm delivery.
- Requires Gistwheel Bridge `0.7.4` and Mediamack companion plugin `1.7.5`.

## v1.8.1 changelog

- **Message push relay:** the Gistwheel bridge no longer checks REST route availability from inside the MVS message-sent event. That runtime check could suppress pushes outside a REST dispatch even though the MVS event confirmed a message was sent. Empty recipient lists are counted for diagnosis.
- **In-app notification links:** supported message, community topic, review and article links now resolve to native app screens, including trusted Mediamack/Gistwheel absolute URLs. Unsupported links retain the safe external-browser fallback.
- **Clearer push status:** a successful Expo request is labelled as accepted but unverified, not delivered. Activity relay diagnostics include mapped and unmapped message recipient totals.
- Requires Gistwheel Bridge `0.7.3` for the message-hook fix and Mediamack companion plugin `1.7.4` for receipt-scheduler diagnostics.

The app is built for **direct APK distribution** from the website and third-party stores. Releases are published on GitHub and the app checks the GitHub Releases API for updates at launch.

## v1.8.0 changelog

- **Activity inbox:** the bell now reads notifications from the unified Gistwheel bridge inbox as well as local push notifications. The unread count refreshes on focus and periodically while Home is open; tapping the inbox marks server notifications read.
- **Cold-start notification recovery:** push notifications opened from a terminated app are saved in the notification inbox; duplicate listener/response events are deduplicated.
- **Push diagnostics:** Settings shows site-wide Expo ticket totals and the bridge activity relay's latest status/code so a `502` rejection or token/credential issue is visible instead of saying only “queued.”
- **Live messaging:** conversation lists refresh every 15 seconds and open threads every 5 seconds while foregrounded; they pause when off-screen.
- **In-app support chat:** Tawk's HTML chat page opens inside an Android WebView restricted to Tawk domains. External links can still be opened explicitly in the browser.
- Requires companion plugin `1.7.3` for receipt timing that follows Expo's recommended 15-minute window; WordPress Cron or an external cron runner must execute scheduled checks.

## v1.7.0 changelog

- **Push diagnostics rebuilt around delivery receipts:** Settings now separates a local Android notification test from a remote push test for this device, shows aggregate server receipt results, and can refresh diagnostics. A server-registered token is no longer presented as proof of push delivery.
- **Expo receipt checks:** the companion plugin checks accepted Expo tickets asynchronously and records aggregate FCM handoff results and safe error codes. Device-invalid receipts are removed; credential errors remain visible for server-side repair.
- Requires Mediamack companion plugin `1.7.2` for device-targeted tests and receipt diagnostics. Push still needs valid Firebase Cloud Messaging credentials configured for the Expo/EAS project.

## v1.6.0 changelog

- **Live chat opens the real chat page:** Tawk embed IDs and script snippets now open the provided `/chat/...?...layout=modern` HTML page instead of the JavaScript-only embed endpoint.
- **Error-report delivery fallback:** when the support endpoint cannot confirm inbox delivery, users can open their email app with the report addressed to `admin@gistwheel.com`.
- **Push status:** the app retains its push test and registration recovery actions. Current server diagnostics show Expo/server delivery rejections, which require valid device registrations and working server-side push credentials; an APK update alone cannot repair those server conditions.

## v1.5.9 changelog

- **Support entries on the profile screen:** Live chat and Report an error now sit alongside Messages, Notifications and Review requests in the profile's account card, so support actions are visible without digging through Settings.

## v1.5.8 changelog

- **In-app notification bell badge:** the home screen notifications bell now shows a count badge of unread notifications, refreshed on focus, so users can see attention without opening the bell.

## v1.5.7 changelog

- **Tawk.to chat opens the chat window:** the live chat resolver now accepts bare Tawk.to room ids, `<accountKey>/<widgetId>` embed pairs, plain tawk.to deep links, and raw embed snippets / script sources. Script suffixes (`.js`), queries, fragments and slashes are normalized, so a pasted embed snippet or widget script URL resolves to the Tawk.to widget host instead of handing back the raw integration code. The chat window is the target; the raw code is never opened.
- **Push registration recovers from rejected tokens:** when the server does not confirm a device token, the cached token is dropped so the next registration mints a fresh token instead of replaying a dead one indefinitely.

## v1.5.6 changelog

- **Tawk.to live chat integrated:** `extra.tawkToChatId` now points at the Tawk.to widget room from your embed snippet (`6b0dc4d77a11e467e28edc53/1k8mshqp3`). The helper accepts bare Tawk.to room ids and embed-style `<accountKey>/<widgetId>` identifiers, and opens the Tawk.to widget host in the platform browser.

## v1.5.5 changelog

- **Recent Community Activity now matches the website:** the home screen reads Mediamack's own activity feed from companion plugin `1.7.0` — approved reviews, review requests, new members and discussions — instead of the `gistwheel.com` blog feed. Cards open the request board, the public review, the member profile or the discussion.
- **Gistwheel tab focuses on the community:** the "Latest Gistwheel articles" row is gone, so the tab opens on discussions and topics.
- **Push delivery recovers from dead tokens:** Expo's `DeviceNotRegistered` and `MismatchedSenderId` tickets now delete the unusable token, and tokens that have not been refreshed by a foreground app open in 90 days are pruned. This stops every future batch from failing on an old install.
- **Actionable push tests:** a failed test now says when the device token is no longer valid, and Settings adds **Refresh device registration** to unregister and mint the current token again.
- Activity needs companion plugin `1.7.0`. Older servers show an "Activity unavailable" message and keep the rest of the app working. The new push recovery lives in `1.7.0` as well.

## v1.5.4 changelog

- **Recent Community Activity:** the home screen now shows the latest three public community posts from the Gistwheel feed. Each card shows the author, time, post text, link preview and reaction/comment/share counts, and opens the native article or community topic when it can be resolved. **View all** switches to the Community tab.
- **Support card:** Settings now groups **Live chat**, **Report an error** and **Visit community** in one place. Live chat opens the configured Tawk.to room; when no room is configured the app explains that instead of opening a dead link.
- **Privacy-safe error reports:** a new `/report-error` screen sends the category, message, optional reproduction steps and app/platform version to the authenticated bridge. Bridge `0.7.0` validates the payload and mails `admin@gistwheel.com`. No tokens, emails, provider keys or private messages are included.
- **Bridge `0.7.0`:** adds `POST /gistwheel-bridge/v1/support/error-reports` with category validation, length limits, sanitization and a diagnostics counter.
- Live chat requires `extra.tawkToChatId` in `app.json` (or `TAWK_TO_CHAT_ID` at build time). Error reports require bridge `0.7.0`; older bridges keep the rest of the app working.

## v1.5.2 changelog

- **New conversations actually open:** the app now calls the bridge create endpoint without the first message, then sends the message through the existing `/messages/send` endpoint. A message-send failure no longer makes the whole conversation look failed; the chat opens and you can retry inside it.
- **Useful messaging errors:** bridge failures now show the server's safe, redacted reason instead of one generic sentence. Auth failures still prompt a reconnect/sign-in instead of showing raw codes.
- **Android push registration fix:** signed builds now require `google-services.json` via the `GOOGLE_SERVICES_JSON` GitHub secret (or a checkout copy) and `expo.android.googleServicesFile` in `app.json`. This removes the `Unable to get Firebase Messaging instance` failure.
- **Explicit Firebase diagnostics:** if a build still lacks Firebase config, Settings states that the APK was built without it instead of showing a cryptic token error.
- No server release is required for the messaging fix; it works with the deployed bridge `0.5.0`. Push still requires companion plugin `1.5.3` for the test action.

## v1.5.1 changelog

- **Real push diagnostics:** registration now reports the actual cause (physical-device requirement, denied/blocked permission, missing project ID, token failure, or server rejection) instead of one generic message. Details are redacted and can be copied with the existing diagnostics report.
- **Push test action:** when companion plugin `1.5.3+` advertises `features.pushTest`, Settings offers **Send test notification**. The server sends one Expo notification to the signed-in account's own devices only and returns no tokens or user data.
- **Clearer Settings:** grouped Connection, Privacy, Notifications, App behaviour, Ad spaces and Maintenance sections with live capability status and actionable push buttons.
- **Messaging actually goes live when the server does:** `/mediamack/v1/config` must keep `features.memberSearch` on, and the public bridge `/config` must advertise `features.memberSearch` and `features.conversationCreate` (bridge `0.5.0+`). Old cached capabilities are normalized safely.
- Requires companion plugin `1.5.3` for the push test/feature flags and private bridge `0.5.0` for member search and conversation creation. Older servers still degrade gracefully; all new fields are optional.

## v1.5.0 changelog

- **Push reliability:** Android notification channels (`default` and `messages`), cached Expo tokens, foreground retry, real push setup status in Settings, sign-out unregister, badge helpers, SDK 58 cold-start tap routing and `mediamack://messages/<id>` support. Tapping a message notification opens the exact thread and clears the launcher badge.
- **Richer chat UX:** unread conversation badges synced to the launcher badge, a **New message** action, long-press to share a bubble, “Sent” state for settled sends, read-on-open via the bridge, quick replies, date dividers and optimistic sends remain.
- **Cross-site member search:** an opt-in **Messages → New message** flow searches public display names through the private bridge. The app never displays emails or private profile fields. Older bridges simply keep the feature hidden.
- **BYOK AI providers:** Settings → **AI providers** adds Free/Pollinations, OpenRouter, Gemini and Hugging Face with clear setup instructions, key storage in `expo-secure-store`, save/remove and a test-connection action. No provider key is embedded in the APK. Private Messages remain excluded and buttons stay hidden until a BYOK key exists.
- **Server kill switches:** `/mediamack/v1/config` may set `features.push`, `features.pushTest`, `features.aiAssist` and `features.memberSearch`. Old servers keep v1.4.9 behaviour for push/AI; member search stays off until both plugins support it.
- **Local diagnostics:** crash reports are saved locally with token/key/email redaction and can be shared or saved as a text file from Settings or the crash screen. Nothing is uploaded automatically.
- No edits to WordPress core, the theme, existing plugins, Reviews Pro, BuddyNext, Jetonomy or WPMediaVerse. Additive contracts only; no direct writes to `bn_*`, `jt_*` or `mvs_*` tables.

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

## What is actually in v1.5.0

| Feature | Where to see it | What must be live |
| --- | --- | --- |
| Native Gistwheel topics | **Gistwheel** tab → validated discussion card → `/community/topic/[id]`; **START A TOPIC** and **Community spaces** actions | Private bridge `0.4.1` on `gistwheel.com`; bridge token available after sign-in |
| Native Gistwheel articles | **Gistwheel** tab → article/discussion cards; a card opens `/gistwheel/article/[id]` only after its WordPress post ID or slug validates | Public `https://gistwheel.com/wp-json/wp/v2/posts`; genuine non-topic discussions still open externally |
| Full review parity | Tap any review in **Reviews** or on a post → `/review/[id]` with editorial verdict, At a Glance, breakdown, PROS/CONS, FAQ, community score, verification badges, requested-by, follow/report and correct criteria scale | Companion plugin `1.4.0+` and Reviews Pro active; older responses degrade gracefully |
| Schema homepage | **Home** chips (e.g. `Article`, `Book`, `MusicRecording`, `SoftwareApplication`) and top reviewer/requester cards | Companion plugin `1.5.1+` for the complete case-sensitive `schemaCategories`, `schemaCards` and `/app/community-leaders`; falls back to the existing feed |
| Native review form | **Write a review** shows server-defined criteria and submits location, proof URL and media IDs | Companion plugin `1.4.0+` for `/mediamack/v1/app/review-form` |
| Review requests | **Reviews → REQUEST A REVIEW** and **View review requests**; fields change with the chosen schema | Companion plugin `1.5.2` for `GET /mediamack/v1/app/review-request-fields`, `POST /mediamack/v1/app/request-review` and richer public `GET /mediamack/v1/app/request-transparency` |
| Messages and push | **Profile → Your account → Messages** → `/messages`, `/messages/new` and `/messages/[id]`; member search, unread badges, grouped bubbles, read-on-open and notification deep links | Companion `1.5.3` with `BRIDGE_SECRET` and `features.memberSearch`/`features.pushTest`, bridge `0.5.0` for member search/conversation creation/read receipts; signed relay target configured on Gistwheel |
| Email OTP | **Login → Sign in with a one-time code** | Companion plugin `1.1.4+`; reuses Reviews Pro email login when available |
| Google / LinkedIn | **Login** provider buttons | Companion plugin `1.1.4+`; site credentials already used by Reviews Pro. No provider app registration change is needed |
| Passkey / Telegram | **Login** handoff buttons | Handoff URL in companion plugin settings or build-time env values; hidden when unavailable |
| Server-driven config | Login buttons, feature flags and capability detection come from `/mediamack/v1/config` | Companion plugin `1.1.0+`; failed checks keep the last successful capabilities |
| AI writing assist | **Settings → AI writing assist** and **AI providers and keys**, then “AI write” in public topic/review/request composers | Opt-in only; Pollinations needs no key; OpenRouter/Gemini/Hugging Face are BYOK; never used in Messages |
| Ads | No ad rendering; no AdMob SDK and no ad crash surface | Ads are disabled at runtime; no action needed |

> **Important:** installing a new APK is required for app-side changes. Companion plugin `1.6.0` is required for schema review requests, complete schema chips, signed push relay, feature flags and the push test; private bridge plugin `0.7.0` on `gistwheel.com` is required for support error reports plus native topics, all-message push, cross-site member search, conversation creation and read receipts. Older versions keep the old behaviour and hide unavailable features.

## Architecture

| Layer | Technology |
| --- | --- |
| App | Expo SDK 58, React Native 0.88, Expo Router, TypeScript |
| Data | WordPress REST API (`/wp-json/wp/v2/*`), Gistwheel APIs (`/wp-json/buddynext/v1/*`) and private bridge (`/wp-json/gistwheel-bridge/v1/*`) |
| Companion plugin | Public repository `Ozconsultz/mediamack-mobile-plugin`, installed as `wp-content/plugins/mediamack-mobile/` |
| Mobile bridge plugin | Private repository `Ozconsultz/gistwheel-mobile-bridge`, installed as `wp-content/plugins/gistwheel-mobile-bridge/` |
| Capability detection | Public `/wp-json/` index plus `/mediamack/v1/config` when the companion plugin is active; successful results are cached so transient failures cannot change login mode |
| Auth | Mediamack bearer tokens, WordPress Application Passwords, bridge SSO tokens, server-side OTP and OAuth exchange |
| Token storage | `expo-secure-store`; bridge tokens and BYOK AI keys are stored separately from plugin tokens |
| Offline | TanStack Query cache and app state persisted with MMKV (7-day cache) |
| Lists | `@shopify/flash-list` for feed, search, saved, reviews, messages and notification lists |
| Article rendering | Sanitized WordPress HTML and a limited Markdown subset rendered with `react-native-render-html`; no WebView is used anywhere in the app |
| Ads | Disabled; no AdMob/AdSense SDK, no ad components and no WebView ad embeds |
| Push | `expo-notifications` + Expo Push Service/FCM; registration requires the companion plugin and relay |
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

1. Download `mediamack-mobile-plugin-1.5.2.zip` (or newer) from the public `Ozconsultz/mediamack-mobile-plugin` releases page.
2. Upload it via **Plugins → Add New → Upload Plugin** and activate **Mediamack Mobile**.
3. Open **Settings → Mediamack Mobile**. The **Quick setup** table shows Ready / Action needed for email codes, Google, LinkedIn, bridge, reviews, push and ads.
4. Enable **Anyone can register** under **Settings → General** if new users should be created by OTP or social sign-in.
5. Confirm `https://mediamack.gistwheel.com/wp-json/mediamack/v1/config` returns `features.push: true`, schema categories/cards, `auth` and `ads`.

The plugin reads social credentials from the same sources the site already uses: `GWR_GOOGLE_CLIENT_ID`, `GWR_GOOGLE_CLIENT_SECRET`, `GWR_LINKEDIN_CLIENT_ID`, `GWR_LINKEDIN_CLIENT_SECRET`, and the `gwr_social_auth_config` filter. It builds an authorization URL with the callback URL already registered by Reviews Pro, so normal website social login is untouched. Secrets are never returned to the app.

Email OTP delegates to the existing Reviews Pro email login when `GWR_Email_Login` is available, so the site’s own email template, challenge expiry and registration policy are reused. The companion endpoint wraps that browser flow in REST and returns a normal Mediamack token session.

### 2. Private bridge plugin (required for messages and native topics)

1. Download the latest private bridge ZIP (`0.7.0` for support error reports and cross-site member search; `0.4.1` still supports existing messages) from `Ozconsultz/gistwheel-mobile-bridge` releases and upload it via **Plugins → Add New → Upload Plugin** on **gistwheel.com**.
2. Add `define('BRIDGE_SECRET', '...');` to that site's `wp-config.php` with the same long random constant used on Mediamack. Bridge readiness is based on this constant alone; no database fallback is used for push.
3. In **Settings → Gistwheel Bridge**, set the Mediamack site URL used for signed push relay (default `https://mediamack.gistwheel.com`).
4. Confirm `https://gistwheel.com/wp-json/gistwheel-bridge/v1/config` reports `auth.secretConfigured: true`, `features.push: true` and, when installed, `features.memberSearch: true`.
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

Bridge routes on `https://gistwheel.com/wp-json`: `GET /gistwheel-bridge/v1/messages/threads`, `GET /gistwheel-bridge/v1/messages/threads/{id}`, `POST /gistwheel-bridge/v1/messages/send`, `POST /gistwheel-bridge/v1/topics/resolve`, `GET /gistwheel-bridge/v1/topics/{id}/replies`, plus the existing spaces, topics, reply and vote routes. Bridge `0.7.0` adds authenticated `POST /gistwheel-bridge/v1/support/error-reports`, which validates the report and mails `admin@gistwheel.com`. Threads and messages include non-sensitive `upstreamStatus`/`mappedUserId` diagnostics.

### Optional bridge contracts for v1.5.0

These are additive and availability-guarded. The app hides the feature when the route is absent or `features.memberSearch` is false.

| Method | Endpoint | Request | Response |
| --- | --- | --- | --- |
| `GET` | `/gistwheel-bridge/v1/members/search` | `search` (min 2 chars), `per_page` | `{ items: [{ id, display_name, avatar_url, source }] }` or `{ members: [...] }` |
| `POST` | `/gistwheel-bridge/v1/messages/conversations` | `{ recipient_id, message? }` | `{ id }`, `{ thread_id }` or `{ conversation_id }` |
| `POST` | `/gistwheel-bridge/v1/messages/threads/{id}/read` | empty body | `{}` |

The search response must **not** include emails or private profile fields. The app copies only the opaque participant ID, display name, avatar and optional site label. Conversation creation must go through the bridge's internal adapters; it must never write directly to `bn_*`, `jt_*` or `mvs_*` tables.

### Cross-site identity and chat

The existing behaviour — creating a Gistwheel account for a Mediamack registrant, or linking an existing one by the same email — is workable but fragile. Email can change, differ in case/alias, or be unverified, and using an email as a public identifier leaks private data.

The better model is a **bridge-owned opaque identity map**:

1. The bridge verifies the email on both sites (or uses an existing verified SSO session).
2. After explicit user consent, it stores a stable mapping between the two internal user IDs.
3. It exposes only an opaque participant ID to the app, never an email or raw user ID from the other site.
4. Member search returns public display names/avatars only, with rate limits.
5. Users can unlink later; blocked/muted members are filtered by the bridge.

That allows a Mediamack member and a Gistwheel member to discover and message each other even when their accounts were created separately. A shared SSO/OIDC provider can be added later, but it is not required for this release.

### Support and live chat

Settings includes a **Support** card with live chat, error reporting and a link to the community site. Error reports are submitted through the authenticated bridge route and mailed to `admin@gistwheel.com`; only the category, free-text message, optional reproduction steps and app/platform metadata are sent.

Live chat opens the direct Tawk.to chat page from `extra.tawkToChatId` in `app.json` (or the `TAWK_TO_CHAT_ID` environment variable at build time). The configured URL is `https://tawk.to/chat/6b0dc4d77a11e467e28edc53/1k8mshqp3?layout=modern`. Tawk embed identifiers and raw script snippets are normalized to this HTML chat page; the app never opens `embed.tawk.to` directly because that address returns JavaScript source rather than a chat page. A bare room id still opens its Tawk.to direct-link URL. When no room is configured, the app explains that live chat is unavailable instead of opening a dead link.

If the authenticated support endpoint cannot confirm that an error-report email was sent, the app offers to open the user's email app with the report addressed to `admin@gistwheel.com`.

### Push payload contract

Send message notifications through the companion relay with either:

```json
{ "type": "message", "threadId": 123, "title": "New message", "body": "…" }
```

or:

```json
{ "url": "/messages/123", "title": "New message", "body": "…" }
```

The app also accepts `mediamack://messages/123` and `mediamack:/messages/123`. `conversation_id`/`conversationId` are accepted as aliases for `threadId`. Android channels are `default` and `messages`.

### BYOK AI providers

**Settings → AI providers** explains each provider in the app:

- **Free / Pollinations:** no key, best effort, prompts may be cached, roughly one draft per 45 seconds.
- **OpenRouter:** create a key at `https://openrouter.ai/keys`; free models have account/project limits.
- **Gemini:** create a key at `https://aistudio.google.com/apikey`; free limits are per project, so never share one key across users.
- **Hugging Face:** create a token at `https://huggingface.co/settings/tokens`; free accounts have no included monthly credits.

Keys are stored in `expo-secure-store` and sent directly from the device to the chosen provider. They never enter MMKV, logs, crash reports, GitHub or the APK. Users can save, replace, remove and test each key. AI buttons remain hidden for private messages and for BYOK providers without a saved key.

## Ads

Ads are disabled in current releases. The AdMob SDK and ad-native module were removed after they caused startup crashes; `AdSlot` is intentionally a no-op and no AdSense/WebView scripts are embedded. Adding ad unit IDs alone does not enable ads. If real ads are introduced later, add `react-native-google-mobile-ads` in a dedicated release with test IDs and a full stability pass; never put provider IDs or secrets in this repository.

## Push notification credentials

Push notifications are only registered when the companion plugin is detected and `features.push` is not explicitly false. Expo Push Service also requires an EAS project (`eas init`); on Android, Expo push delivery already uses **FCM**. The signed build must include the public Firebase Android client config as `google-services.json`; CI injects it from the `GOOGLE_SERVICES_JSON` GitHub secret and `app.json` points to it with `expo.android.googleServicesFile`. You do not need to add Firebase Auth, Firestore or a second backend. The Firebase service-account private key belongs in Expo/EAS credentials or on the server only, never in the APK or repository.

Tokens stay on Mediamack; the Gistwheel bridge sends signed server-to-server relay requests to `/mediamack/v1/push/relay`, which targets the linked user's Expo token. The `mvs_message_sent` hook covers every new private message, including messages sent from the website. The app retries registration when it returns to the foreground, caches the last token, shows the exact failure reason in Settings and unregisters on sign-out. Companion `1.5.3` adds **Send test notification**, which posts to the authenticated `/mediamack/v1/push/test` route and targets only the signed-in account. Verify both publish notifications and cross-site message notifications on a physical device — Expo Go and emulators cannot prove native push delivery. The existing OneSignal web-push plugin on the site is untouched.

Firebase/FCM reduces polling and battery work because the OS delivers messages while the app is closed, but it does not replace app logic, sync read state, or create Telegram-style bubbles. True MessagingStyle grouping, quick replies and Android chat bubbles require a native config plugin and are deliberately deferred until basic delivery and deep links are proven.

## Releasing an APK

1. Bump `version` in `app.json` and `package.json`, and increment `android.versionCode` in `app.json` (v1.5.5 uses `versionCode: 23`). Ensure the `GOOGLE_SERVICES_JSON` secret is set or `google-services.json` is present.
2. Run `npx tsc --noEmit` and `npx expo export --platform android --output-dir dist`.
3. Commit and push a tag: `git tag v1.5.2 && git push origin v1.5.2`.
4. `build-apk.yml` builds a signed ARM-only APK locally on GitHub Actions with EAS-managed credentials and attaches it to the GitHub release.
5. If a tag already exists but the release asset is missing, run the workflow manually from `main`; it reads the version from `package.json` and attaches the APK to the matching release tag.

Repository secrets required:

- `EXPO_TOKEN` — from `https://expo.dev/settings/access-tokens`; add it as the GitHub repository secret. Never paste it in chat or commits.

Download the APK from the GitHub release page and host it on the website (for example `https://mediamack.gistwheel.com/downloads/mediamack.apk`) and on third-party stores. Keep the same EAS signing key for every release so sideloaded installs can upgrade without uninstalling. The website theme's APK download link is edited manually; this repository does not change the theme.

## In-app updates

`src/lib/updates.ts` checks `https://api.github.com/repos/Ozconsultz/mediamack-mobile/releases/latest`, compares the tag with the bundled app version, and downloads the signed APK in the background by default. The user can turn this off in **Settings → Automatic updates**. When a download is ready, the app opens an install prompt; Android requires the final confirmation for sideloaded APKs. If installation is not possible, the user is sent to the release page.

## Verification checklist

After installing the new plugin and APK, check these in order:

1. `/wp-json/mediamack/v1/config` reports the full schema category list and `features.push: true`; `/gistwheel-bridge/v1/config` reports version `0.4.1+`, `features.push: true` and (when installed) `features.memberSearch: true`.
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
14. Settings shows a real push status; **Retry push setup** works after denying/re-enabling permission, and signing out removes the stored token.
15. A cold-start tap on a message notification opens the exact thread and clears the launcher badge; a message thread opened from a list clears its unread count through the bridge.
16. With `features.memberSearch: true`, **Messages → New message** finds public members from both sites and starts a conversation without exposing emails.
17. Settings → **AI providers** saves/removes an OpenRouter, Gemini or Hugging Face key, passes **Test connection**, and the chosen provider appears as the active AI source. AI buttons never appear in Messages.
18. Diagnostics can be shared or saved as a text file, and the report contains no tokens, keys, emails or private message text.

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
- Quick writing prompts are local, offline templates. The optional Pollinations assist is a best-effort public service and may cache prompts; BYOK providers are user-owned. No provider keys are bundled in the APK.
