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
}

/** Requests permission and returns an Expo push token, or null when unavailable. */
export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice || Platform.OS === 'web') return null;

  let status = (await Notifications.getPermissionsAsync()).status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#E8543F',
    });
  }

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
    const token = mmkv.getString(STORAGE_KEYS.pushToken);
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
    const withSettings = Notifications as unknown as { openSettingsAsync?: () => Promise<void> };
    if (typeof withSettings.openSettingsAsync === 'function') {
      await withSettings.openSettingsAsync();
      return;
    }
  } catch {
    // Fall through to the generic app settings screen.
  }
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
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const text = firstString(value);
  return text && /^\d+$/.test(text) ? text : undefined;
}

/** Resolves a notification into an in-app path or a safe external URL. */
export function notificationUrl(data: Record<string, unknown> | undefined): string | undefined {
  if (!data) return undefined;

  const type = firstString(data.type)?.toLowerCase();
  const threadId =
    firstId(data.threadId) ??
    firstId(data.thread_id) ??
    firstId(data.conversationId) ??
    firstId(data.conversation_id);
  if (type === 'message' && threadId) return `/messages/${threadId}`;

  const raw = data.url ?? data.postUrl ?? data.post_url ?? data.link;
  return firstString(raw);
}

/** Only absolute in-app paths are safe for the router; //host is not. */
export function internalNotificationRoute(raw?: string): string | undefined {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return undefined;
  return raw;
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

/** Handles a tap that happened while the app was not running. */
export async function getInitialNotificationUrl(): Promise<string | undefined> {
  try {
    const api = Notifications as unknown as {
      getInitialNotification?: () => Promise<NotificationResponseLike | null>;
      getInitialNotificationAsync?: () => Promise<NotificationResponseLike | null>;
    };
    const getInitial = api.getInitialNotification ?? api.getInitialNotificationAsync;
    if (typeof getInitial !== 'function') return undefined;
    return urlFromResponse(await getInitial());
  } catch {
    return undefined;
  }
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
    onTap?.(url);
  });

  return () => {
    received.remove();
    response.remove();
  };
}
