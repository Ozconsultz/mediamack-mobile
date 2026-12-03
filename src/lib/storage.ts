import { clearAllAiKeys, type AiProviderId } from './aiKeys';
import { mmkv } from './mmkv';
import type { ServerCapabilities } from './server';
import { clearTokens } from './token';

export const STORAGE_KEYS = {
  bookmarks: 'mediamack.bookmarks',
  drafts: 'mediamack.drafts',
  notifications: 'mediamack.notifications',
  preferences: 'mediamack.preferences',
  settings: 'mediamack.settings',
  pushToken: 'mediamack.pushToken',
  serverCapabilities: 'mediamack.serverCapabilities',
  updateState: 'mediamack.updateState',
  lastCrash: 'mediamack.lastCrash',
} as const;

const DRAFT_PREFIX = 'mediamack.draft.';

export interface StoredNotification {
  id: string;
  title: string;
  body: string;
  url?: string;
  receivedAt: string;
  read: boolean;
  source?: 'buddynext' | 'jetonomy' | 'mvs' | 'mediamack' | 'device';
}

export interface AppSettings {
  biometricLock: boolean;
  notificationsEnabled: boolean;
  autoUpdateEnabled: boolean;
  aiAssistEnabled: boolean;
  aiProvider: AiProviderId;
}

/** Returns the last successful capability detection, never a failed fallback. */
export function getCachedServerCapabilities(): ServerCapabilities | undefined {
  try {
    const raw = mmkv.getString(STORAGE_KEYS.serverCapabilities);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as Partial<ServerCapabilities>;
    if (!value || typeof value !== 'object') return undefined;
    // Only the original flags are required: capabilities cached by v1.4.9 do
    // not know about the new optional flags. Missing values get safe defaults
    // instead of discarding a good cache and briefly flipping login mode.
    const flags = [
      'plugin',
      'applicationPasswords',
      'tokenAuth',
      'registration',
      'pluginUploads',
      'push',
    ] as const;
    if (!flags.every((flag) => typeof value[flag] === 'boolean')) return undefined;
    return {
      ...(value as ServerCapabilities),
      aiAssist: typeof value.aiAssist === 'boolean' ? value.aiAssist : Boolean(value.plugin),
      pushTest: typeof value.pushTest === 'boolean' ? value.pushTest : false,
      memberSearch:
        typeof value.memberSearch === 'boolean' ? value.memberSearch : false,
    };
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
  aiAssistEnabled: false,
  aiProvider: 'pollinations',
};

export async function getSettings(): Promise<AppSettings> {
  const stored = await readJson<Partial<AppSettings>>(STORAGE_KEYS.settings);
  // Merge defaults so settings saved before a new opt-in flag was introduced
  // still get an explicit boolean value.
  const merged = { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
  const validProviders: AiProviderId[] = [
    'pollinations',
    'openrouter',
    'gemini',
    'huggingface',
  ];
  if (!validProviders.includes(merged.aiProvider)) merged.aiProvider = 'pollinations';
  return merged;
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

/** Small persisted UI preferences, such as the last review filter or schema chip. */
export function getPreference<T>(key: string, fallback: T): T {
  const all = readJsonSync<Record<string, unknown>>(STORAGE_KEYS.preferences, {});
  return Object.prototype.hasOwnProperty.call(all, key) ? (all[key] as T) : fallback;
}

export function savePreference<T>(key: string, value: T): void {
  const all = readJsonSync<Record<string, unknown>>(STORAGE_KEYS.preferences, {});
  mmkv.set(STORAGE_KEYS.preferences, JSON.stringify({ ...all, [key]: value }));
}

/** Composer drafts are local-only text and are never sent as credentials. */
export function getDraft(key: string): string {
  return mmkv.getString(`${DRAFT_PREFIX}${key}`) ?? '';
}

export function getJsonDraft<T>(key: string, fallback: T): T {
  try {
    const raw = getDraft(key);
    if (!raw) return fallback;
    return (JSON.parse(raw) as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveDraft(key: string, value: string): void {
  const storageKey = `${DRAFT_PREFIX}${key}`;
  if (value) mmkv.set(storageKey, value);
  else mmkv.delete(storageKey);
}

export function saveJsonDraft<T>(key: string, value: T): void {
  saveDraft(key, JSON.stringify(value));
}

export function clearDraft(key: string): void {
  mmkv.delete(`${DRAFT_PREFIX}${key}`);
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
    JSON.stringify([item, ...current.filter((stored) => stored.id !== item.id)].slice(0, 100)),
  );
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  const current = await getNotifications();
  mmkv.set(
    STORAGE_KEYS.notifications,
    JSON.stringify(
      current.map((item) =>
        !ids || ids.includes(item.id) ? { ...item, read: true } : item,
      ),
    ),
  );
}

export async function clearNotifications(): Promise<void> {
  mmkv.delete(STORAGE_KEYS.notifications);
}

/** Clears app-local state and secure auth tokens for crash recovery. */
export async function resetLocalData(): Promise<void> {
  Object.values(STORAGE_KEYS).forEach((key) => mmkv.delete(key));
  mmkv.getAllKeys().forEach((key) => {
    if (key.startsWith(DRAFT_PREFIX)) mmkv.delete(key);
  });
  mmkv.delete('mediamack.query-cache');
  await clearTokens();
  await clearAllAiKeys();
}

function readJsonSync<T>(key: string, fallback: T): T {
  try {
    const raw = mmkv.getString(key);
    if (!raw) return fallback;
    return (JSON.parse(raw) as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = mmkv.getString(key);
    if (!raw) return null;
    return (JSON.parse(raw) as T | null) ?? null;
  } catch {
    return null;
  }
}
