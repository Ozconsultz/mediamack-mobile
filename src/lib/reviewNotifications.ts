import { requestData } from './http';

export interface MediamackNotification {
  id: string;
  title: string;
  message: string;
  url?: string;
  createdAt: string;
  isUnread: boolean;
}

export interface MediamackNotificationPage {
  items: MediamackNotification[];
  unreadCount: number;
}

/** Reads the authenticated Mediamack/Reviews Pro notification inbox. */
export function getMediamackNotifications(signal?: AbortSignal): Promise<MediamackNotificationPage> {
  return requestData<MediamackNotificationPage>({
    path: '/mediamack/v1/app/notifications',
    auth: true,
    signal,
  });
}

/** Marks selected Mediamack and Reviews Pro notifications as read. */
export async function markMediamackNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await requestData<{ marked: number; unreadCount: number }>({
    path: '/mediamack/v1/app/notifications/read',
    method: 'POST',
    auth: true,
    body: { ids },
  });
}
