import { mmkv } from './mmkv';
import type { ServerCapabilities } from './server';
import { clearTokens } from './token';

export const STORAGE_KEYS = {
  bookmarks: 'mediamack.bookmarks',
  notifications: 'mediamack.notifications',
  settings: 'mediamack.settings',
  pushToken: 'mediamack.pushToken',
  serverCapabilities: 'mediamack.serverCapabilities',
  updateState: 'mediamack.updateState',
} as const;

export interface StoredNotification {
  id: string;
  title: string;
  body: string;
  url?: string;
  receivedAt: string;
  read: boolean;
}

export interface AppSettings {
  biometricLock: boolean;
  notificationsEnabled: boolean;
  autoUpdateEnabled: boolean;
}

/** Returns the last successful capability detection, never a failed fallback. */
export function getCachedServerCapabilities(): ServerCapabilities | undefined {
  try {
    const raw = mmkv.getString(STORAGE_KEYS.serverCapabilities);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as ServerCapabilities;
    if (!value || typeof value !== 'object') return undefined;
    const flags = [
      'plugin',
      'applicationPasswords',
      'tokenAuth',
      'registration',
      'pluginUploads',
      'push',
    ] as const;
    if (!flags.every((flag) => typeof value[flag] === 'boolean')) return undefined;
    return value;
  } catch {
    return undefined;
  }
}

/** Persists only a successful detection so transient network failures cannot flip login mode. */
export function saveCachedServerCapabilities(capabilities: ServerCapabilities): void {
  mmkv.set(STORAGE_KEYS.serverCapabilities, JSON.stringify(capabilities));
}

export interface UpdateState {
  lastCheckedAt?: string;
  lastSeenVersion?: string;
  dismissedVersion?: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  biometricLock: false,
  notificationsEnabled: true,
  autoUpdateEnabled: true,
};

export async function getSettings(): Promise<AppSettings> {
  return (await readJson<AppSettings>(STORAGE_KEYS.settings)) ?? DEFAULT_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  mmkv.set(STORAGE_KEYS.settings, JSON.stringify(settings));
}

export async function getUpdateState(): Promise<UpdateState> {
  return (await readJson<UpdateState>(STORAGE_KEYS.updateState)) ?? {};
}

export async function saveUpdateState(patch: Partial<UpdateState>): Promise<void> {
  const current = await getUpdateState();
  mmkv.set(STORAGE_KEYS.updateState, JSON.stringify({ ...current, ...patch }));
}

export async function getBookmarks(): Promise<number[]> {
  return (await readJson<number[]>(STORAGE_KEYS.bookmarks)) ?? [];
}

export async function saveBookmarks(ids: number[]): Promise<void> {
  mmkv.set(STORAGE_KEYS.bookmarks, JSON.stringify(ids));
}

export async function toggleBookmark(postId: number): Promise<number[]> {
  const current = await getBookmarks();
  const next = current.includes(postId)
    ? current.filter((id) => id !== postId)
    : [postId, ...current];
  await saveBookmarks(next);
  return next;
}

export async function getNotifications(): Promise<StoredNotification[]> {
  return (await readJson<StoredNotification[]>(STORAGE_KEYS.notifications)) ?? [];
}

export async function storeNotification(item: StoredNotification): Promise<void> {
  const current = await getNotifications();
  mmkv.set(
    STORAGE_KEYS.notifications,
    JSON.stringify([item, ...current].slice(0, 100)),
  );
}

export async function markNotificationsRead(): Promise<void> {
  const current = await getNotifications();
  mmkv.set(
    STORAGE_KEYS.notifications,
    JSON.stringify(current.map((item) => ({ ...item, read: true }))),
  );
}

export async function clearNotifications(): Promise<void> {
  mmkv.delete(STORAGE_KEYS.notifications);
}

/** Clears app-local state and secure auth tokens for crash recovery. */
export async function resetLocalData(): Promise<void> {
  Object.values(STORAGE_KEYS).forEach((key) => mmkv.delete(key));
  mmkv.delete('mediamack.query-cache');
  await clearTokens();
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = mmkv.getString(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
