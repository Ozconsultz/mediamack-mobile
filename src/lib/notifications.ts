import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { EAS_PROJECT_ID, SITE_URL } from '@/config';
import { GISTWHEEL_SITE_URL } from '@/lib/gistwheelFeed';
import { ApiError, requestData } from './http';
import { mmkv } from './mmkv';
import { STORAGE_KEYS, StoredNotification, storeNotification } from './storage';

export type PushIssueCode =
  | 'device-unsupported'
  | 'permission-denied'
  | 'permission-blocked'
  | 'project-id-missing'
  | 'token-failed'
  | 'firebase-config-missing'
  | 'server-registration-failed'
  | 'no-token';

/** A redacted, user-readable reason why push setup did not complete. */
export interface PushIssue {
  code: PushIssueCode;
  message: string;
  detail?: string;
  at: string;
}

export interface PushTokenResult {
  token?: string;
  issue?: PushIssue;
}

export interface PushTestResult {
  sent: boolean;
  message: string;
  delivery: 'queued' | 'not-accepted';
}

export interface PushSyncResult {
  registered: boolean;
  message?: string;
}

configureHandler();

export function makePushIssue(
  code: PushIssueCode,
  message: string,
  detail?: unknown,
): PushIssue {
  const clean = redactDetail(detail);
  return {
    code,
    message,
    ...(clean ? { detail: clean } : {}),
    at: new Date().toISOString(),
  };
}

/** Converts request failures into diagnostics without leaking token material. */
export function pushIssueFromError(
  error: unknown,
  code: PushIssueCode = 'server-registration-failed',
): PushIssue {
  if (error instanceof ApiError) {
    const message =
      error.status === 401
        ? 'Your session expired. Sign in again to register this device.'
        : error.status === 404
          ? 'This website does not support push registration yet. Ask the site owner to update the companion plugin.'
          : error.message || 'The server rejected push registration.';
    return makePushIssue(code, message, error.status ? `HTTP ${error.status}` : undefined);
  }
  const message = error instanceof Error ? error.message : 'An unexpected error occurred.';
  if (
    code === 'token-failed' &&
    /firebase|google[- ]?services/i.test(message)
  ) {
    return makePushIssue(
      'firebase-config-missing',
      'This APK was built without Android Firebase configuration. The next signed build will fix it; until then, push cannot register.',
      message,
    );
  }
  return makePushIssue(code, message, error);
}

function redactDetail(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  let text: string;
  try {
    text = value instanceof Error ? value.message : typeof value === 'string' ? value : JSON.stringify(value);
  } catch {
    return undefined;
  }
  if (!text) return undefined;
  text = text
    .replace(/ExponentPushToken\[[^\]]+\]/g, 'ExponentPushToken[redacted]')
    .replace(/ExpoPushToken\[[^\]]+\]/g, 'ExpoPushToken[redacted]')
    .replace(/\bgmu_[A-Za-z0-9_-]{8,}\b/g, 'gmu_[redacted]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[redacted]');
  return text.slice(0, 400);
}

function configureHandler() {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Notifications are unavailable in some environments (e.g. web).
  }
  if (Platform.OS === 'android') void ensureAndroidChannels();
}

async function ensureAndroidChannels(): Promise<void> {
  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      description: 'General Mediamack notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#E8543F',
    });
    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      description: 'Private conversation alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 180, 180, 180],
      lightColor: '#176BC7',
    });
  } catch {
    // Channel creation is best-effort on unsupported platforms.
  }
}

/**
 * Requests permission and returns a token, or the exact reason setup failed.
 * No token or secret is ever included in an issue detail.
 */
export async function registerForPushNotifications(): Promise<PushTokenResult> {
  if (Platform.OS === 'web') {
    return { issue: makePushIssue('device-unsupported', 'Push notifications are not available on web.') };
  }
  if (!Device.isDevice) {
    return {
      issue: makePushIssue(
        'device-unsupported',
        'Push notifications require a physical Android device.',
      ),
    };
  }

  await ensureAndroidChannels();

  let permission: Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;
  try {
    permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await Notifications.requestPermissionsAsync();
    }
  } catch (error) {
    return { issue: pushIssueFromError(error, 'permission-denied') };
  }

  if (permission.status !== 'granted') {
    const blocked = permission.canAskAgain === false;
    return {
      issue: makePushIssue(
        blocked ? 'permission-blocked' : 'permission-denied',
        blocked
          ? 'Notifications are blocked for Mediamack. Allow them in Android settings, then retry.'
          : 'Notification permission was not granted. Allow notifications, then retry.',
        permission.status,
      ),
    };
  }

  const projectId = EAS_PROJECT_ID || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId || projectId.startsWith('00000000')) {
    return {
      issue: makePushIssue(
        'project-id-missing',
        'This build has no push project ID. Reinstall the signed APK from the latest release.',
      ),
    };
  }

  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token?.data) {
      return { issue: makePushIssue('token-failed', 'The push service did not return a device token.') };
    }
    mmkv.set(STORAGE_KEYS.pushToken, token.data);
    return { token: token.data };
  } catch (error) {
    return { issue: pushIssueFromError(error, 'token-failed') };
  }
}

/** Returns the last token that was successfully minted on this device. */
export function getCachedPushToken(): string | undefined {
  try {
    return mmkv.getString(STORAGE_KEYS.pushToken) || undefined;
  } catch {
    return undefined;
  }
}

/** Drops the cached device token after the server rejected it as stale. */
export function clearCachedPushToken(): void {
  try {
    mmkv.delete(STORAGE_KEYS.pushToken);
  } catch {
    // Best-effort local cleanup; the next registration mints a fresh token.
  }
}

/**
 * Watches for Expo token rotation and caches the replacement immediately.
 * The callback is responsible for re-registering it on the server.
 */
export function watchPushTokenRotation(onToken: (token: string) => void): () => void {
  const api = Notifications as unknown as {
    addPushTokenListener?: (
      listener: (token: { data?: string } | null | undefined) => void,
    ) => { remove: () => void };
  };
  if (typeof api.addPushTokenListener !== 'function') return () => undefined;

  const subscription = api.addPushTokenListener((token) => {
    const next = firstString(token?.data);
    if (!next) return;
    mmkv.set(STORAGE_KEYS.pushToken, next);
    onToken(next);
  });
  return () => subscription.remove();
}

/** Sends the token to WordPress so the server can deliver notifications. */
export async function syncPushToken(token: string): Promise<PushSyncResult> {
  const response = await requestData<{
    registered?: unknown;
    success?: unknown;
    message?: unknown;
    error?: unknown;
  }>({
    path: '/mediamack/v1/push/register',
    method: 'POST',
    auth: true,
    body: { token, platform: Platform.OS },
  });
  const registered = response?.registered === true || response?.success === true;
  const message =
    firstString(response?.message) ||
    firstString(response?.error) ||
    (registered ? undefined : 'The server did not confirm device registration.');
  return { registered, ...(message ? { message } : {}) };
}

/** Sends one account-scoped test notification through the companion plugin. */
export async function sendTestPush(): Promise<PushTestResult> {
  const token = getCachedPushToken();
  if (!token) throw new Error('This device has no registered push token. Refresh device registration first.');

  const response = await requestData<{
    sent?: boolean;
    accepted?: number;
    delivery?: string;
    message?: string;
  }>({
    path: '/mediamack/v1/push/test',
    method: 'POST',
    auth: true,
    body: { token },
    timeoutMs: 20000,
  });
  const sent = Boolean(
    response?.sent || (typeof response?.accepted === 'number' && response.accepted > 0),
  );
  return {
    sent,
    delivery: sent ? 'queued' : 'not-accepted',
    message:
      firstString(response?.message) ??
      (sent
        ? 'Expo accepted the test request. Delivery to this device is not confirmed yet.'
        : 'The push service did not accept the test notification.'),
  };
}

/** Posts a local notification to distinguish Android display/permission issues from remote delivery. */
export async function scheduleLocalNotificationTest(): Promise<void> {
  if (Platform.OS === 'web') {
    throw new Error('Local notifications are not available on web.');
  }

  await ensureAndroidChannels();
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (permission.status !== 'granted') {
    throw new Error('Notification permission is not enabled for Mediamack.');
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Mediamack notification test',
      body: 'Local notifications are showing on this device.',
      data: { type: 'local_test' },
      sound: 'default',
    },
    trigger: null,
  });
}

export async function unregisterPushToken(): Promise<void> {
  try {
    const token = getCachedPushToken();
    if (token) {
      await requestData({
        path: '/mediamack/v1/push/unregister',
        method: 'POST',
        auth: true,
        body: { token },
      });
    }
  } catch {
    // Offline or already revoked.
  }
  mmkv.delete(STORAGE_KEYS.pushToken);
}

/** Opens OS notification settings so a denied permission can be recovered. */
export async function openNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Nothing else can be done on this platform.
  }
}

function firstString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function firstId(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
  const text = firstString(value);
  return text && /^\d+$/.test(text) ? text : undefined;
}

function nested(data: Record<string, unknown>, keys: string[]): Record<string, unknown> | undefined {
  for (const key of keys) {
    const value = data[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  }
  return undefined;
}

function lookup(data: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (data[key] !== undefined && data[key] !== null) return data[key];
  }
  const child = nested(data, ['data', 'body', 'payload', 'notification', 'aps']);
  return child ? lookup(child, keys) : undefined;
}

const THREAD_ID_KEYS = [
  'threadId',
  'thread_id',
  'threadID',
  'conversationId',
  'conversation_id',
  'conversationID',
  'thread',
  'conversation',
  'messageThreadId',
];

/** Resolves a notification into an in-app path or a safe external URL. */
export function notificationUrl(data: Record<string, unknown> | undefined): string | undefined {
  if (!data) return undefined;

  const type = firstString(lookup(data, ['type', 'notificationType']))?.toLowerCase();
  const threadId = firstId(lookup(data, THREAD_ID_KEYS));
  if ((type === 'message' || threadId) && threadId) return `/messages/${threadId}`;

  const raw = lookup(data, ['url', 'postUrl', 'post_url', 'link', 'deepLink', 'deep_link']);
  const text = firstString(raw);
  return internalNotificationRoute(text) ?? text;
}

/** Only safe in-app paths and our own custom scheme are accepted by the router. */
export function internalNotificationRoute(raw?: string | null): string | undefined {
  const value = firstString(raw);
  if (!value) return undefined;

  let path: string;
  if (value.startsWith('mediamack://')) {
    path = `/${value.slice('mediamack://'.length)}`;
  } else if (value.startsWith('mediamack:/')) {
    path = `/${value.slice('mediamack:/'.length).replace(/^\/+/, '')}`;
  } else if (value.startsWith('/')) {
    if (value.startsWith('//')) return undefined;
    path = value;
  } else {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return undefined;
    }
    const allowedHosts = [SITE_URL, GISTWHEEL_SITE_URL].flatMap((siteUrl) => {
      try {
        return [new URL(siteUrl).hostname];
      } catch {
        return [];
      }
    });
    if (
      url.protocol !== 'https:' ||
      !allowedHosts.includes(url.hostname)
    ) {
      return undefined;
    }
    path = url.pathname;
  }

  const normalizedPath = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (/^\/messages?\/\d+$/.test(normalizedPath)) {
    return normalizedPath.replace(/^\/message\//, '/messages/');
  }
  const topicMatch = normalizedPath.match(/^\/community\/(\d+)$/);
  if (topicMatch) return `/community/topic/${topicMatch[1]}`;
  if (/^\/community\/topic\/\d+$/.test(normalizedPath)) return normalizedPath;
  if (/^\/gistwheel\/article\/\d+$/.test(normalizedPath)) return normalizedPath;
  if (/^\/review\/\d+$/.test(normalizedPath)) return normalizedPath;
  if (/^\/post\/[A-Za-z0-9_-]+$/.test(normalizedPath)) return normalizedPath;
  if (
    [
      '/community/new',
      '/community/spaces',
      '/messages',
      '/messages/new',
      '/notifications',
      '/requests',
      '/settings',
    ].includes(normalizedPath)
  ) {
    return normalizedPath;
  }
  return undefined;
}

type NotificationResponseLike = {
  notification?: {
    request?: {
      identifier?: string;
      content?: { data?: unknown; title?: string | null; body?: string | null };
    };
  };
};

function urlFromResponse(response: NotificationResponseLike | null | undefined): string | undefined {
  const content = response?.notification?.request?.content;
  if (!content || typeof content !== 'object') return undefined;
  const data =
    'data' in content && content.data && typeof content.data === 'object'
      ? (content.data as Record<string, unknown>)
      : undefined;
  return notificationUrl(data);
}

function notificationFromResponse(
  response: NotificationResponseLike | null | undefined,
): StoredNotification | undefined {
  const content = response?.notification?.request?.content;
  if (!content || typeof content !== 'object') return undefined;
  const data =
    'data' in content && content.data && typeof content.data === 'object'
      ? (content.data as Record<string, unknown>)
      : undefined;
  if (firstString(data?.type) === 'local_test') return undefined;
  const id = response.notification?.request?.identifier;
  if (!id) return undefined;
  return {
    id,
    title: content.title ?? '',
    body: content.body ?? '',
    url: notificationUrl(data),
    receivedAt: new Date().toISOString(),
    read: true,
  };
}

/** Handles a tap that happened while the app was not running (SDK 58 API). */
export async function getInitialNotificationUrl(): Promise<string | undefined> {
  try {
    const api = Notifications as unknown as {
      getLastNotificationResponse?: () => Promise<NotificationResponseLike | null>;
      clearLastNotificationResponse?: () => Promise<void>;
    };
    if (typeof api.getLastNotificationResponse !== 'function') return undefined;
    const response = await api.getLastNotificationResponse();
    const url = urlFromResponse(response);
    const item = notificationFromResponse(response);
    if (item) await storeNotification(item);
    if (response) await api.clearLastNotificationResponse?.();
    return url;
  } catch {
    return undefined;
  }
}

async function changeBadge(delta: number): Promise<void> {
  try {
    const current = await Notifications.getBadgeCountAsync();
    await Notifications.setBadgeCountAsync(Math.max(0, current + delta));
  } catch {
    // Badges are cosmetic; never block notification handling.
  }
}

/** Keeps the launcher badge aligned with unread conversations. */
export async function setMessageBadgeCount(count: number): Promise<void> {
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, Math.trunc(count)));
  } catch {
    // Ignore unsupported platforms.
  }
}

export async function clearNotificationBadge(): Promise<void> {
  await setMessageBadgeCount(0);
}

/** Stores received notifications locally and routes taps to the provided handler. */
export function startNotificationListeners(
  onTap?: (url?: string) => void,
  onReceived?: (data?: Record<string, unknown>) => void,
): () => void {
  const received = Notifications.addNotificationReceivedListener((notification) => {
    const content = notification.request.content;
    const data = content.data as Record<string, unknown> | undefined;
    if (firstString(data?.type) === 'local_test') return;
    onReceived?.(data);
    const item: StoredNotification = {
      id: notification.request.identifier,
      title: content.title ?? '',
      body: content.body ?? '',
      url: notificationUrl(data),
      receivedAt: new Date().toISOString(),
      read: false,
    };
    void storeNotification(item);
    void changeBadge(1);
  });

  const response = Notifications.addNotificationResponseReceivedListener((event) => {
    const content = event.notification.request.content;
    const data = content.data as Record<string, unknown> | undefined;
    if (firstString(data?.type) === 'local_test') return;
    const url = notificationUrl(data);
    void storeNotification({
      id: event.notification.request.identifier,
      title: content.title ?? '',
      body: content.body ?? '',
      url,
      receivedAt: new Date().toISOString(),
      read: true,
    });
    void changeBadge(-1);
    onTap?.(url);
  });

  return () => {
    received.remove();
    response.remove();
  };
}
