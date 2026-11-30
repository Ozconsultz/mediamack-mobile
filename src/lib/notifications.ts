import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { EAS_PROJECT_ID } from '@/config';
import { requestData } from './http';
import { mmkv } from './mmkv';
import { STORAGE_KEYS, StoredNotification, storeNotification } from './storage';

configureHandler();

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

/** Requests permission and returns an Expo push token, or null when unavailable. */
export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice || Platform.OS === 'web') return null;

  await ensureAndroidChannels();

  let status = (await Notifications.getPermissionsAsync()).status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return null;

  const projectId = EAS_PROJECT_ID || Constants.expoConfig?.extra?.eas?.projectId;
  try {
    const token = await Notifications.getExpoPushTokenAsync(
      projectId && !projectId.startsWith('00000000') ? { projectId } : undefined,
    );
    mmkv.set(STORAGE_KEYS.pushToken, token.data);
    return token.data;
  } catch {
    return null;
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

/** Sends the token to WordPress so the server can deliver notifications. */
export async function syncPushToken(token: string): Promise<void> {
  await requestData({
    path: '/mediamack/v1/push/register',
    method: 'POST',
    auth: true,
    body: { token, platform: Platform.OS },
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

  if (value.startsWith('/')) {
    return value.startsWith('//') ? undefined : value;
  }

  if (value.startsWith('mediamack://')) {
    const rest = value.slice('mediamack://'.length);
    if (/^messages?\/\d+/.test(rest)) return `/${rest.replace(/^message\//, 'messages/')}`;
    if (rest.startsWith('/') && !rest.startsWith('//')) return rest;
  }

  if (value.startsWith('mediamack:/')) {
    const rest = value.slice('mediamack:/'.length);
    if (/^\/?messages?\/\d+/.test(rest)) return `/${rest.replace(/^\//, '').replace(/^message\//, 'messages/')}`;
  }

  return undefined;
}

type NotificationResponseLike = {
  notification?: { request?: { content?: { data?: unknown } } };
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
    if (url) await api.clearLastNotificationResponse?.();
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
export function startNotificationListeners(onTap?: (url?: string) => void): () => void {
  const received = Notifications.addNotificationReceivedListener((notification) => {
    const content = notification.request.content;
    const item: StoredNotification = {
      id: notification.request.identifier,
      title: content.title ?? '',
      body: content.body ?? '',
      url: notificationUrl(content.data as Record<string, unknown> | undefined),
      receivedAt: new Date().toISOString(),
      read: false,
    };
    void storeNotification(item);
    void changeBadge(1);
  });

  const response = Notifications.addNotificationResponseReceivedListener((event) => {
    const content = event.notification.request.content;
    const url = notificationUrl(content.data as Record<string, unknown> | undefined);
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
