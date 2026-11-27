import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { EAS_PROJECT_ID } from '@/config';
import { requestData } from './http';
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
    await AsyncStorage.setItem(STORAGE_KEYS.pushToken, token.data);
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
    const token = await AsyncStorage.getItem(STORAGE_KEYS.pushToken);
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
  await AsyncStorage.removeItem(STORAGE_KEYS.pushToken);
}

function notificationUrl(data: Record<string, unknown> | undefined): string | undefined {
  if (!data) return undefined;
  const raw = data.url ?? data.postUrl ?? data.link;
  return typeof raw === 'string' ? raw : undefined;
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
    void storeNotification({
      id: event.notification.request.identifier,
      title: content.title ?? '',
      body: content.body ?? '',
      url: notificationUrl(content.data as Record<string, unknown> | undefined),
      receivedAt: new Date().toISOString(),
      read: true,
    });
    onTap?.(notificationUrl(content.data as Record<string, unknown> | undefined));
  });

  return () => {
    received.remove();
    response.remove();
  };
}
