import { MMKV } from 'react-native-mmkv';
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

/**
 * Single MMKV store for non-sensitive app state.
 *
 * Tokens deliberately stay in expo-secure-store (Keychain / Keystore) and are
 * never written here. This store replaces AsyncStorage for bookmarks,
 * settings, notifications, update state and the TanStack Query cache.
 */
export const mmkv = new MMKV({ id: 'mediamack.app' });

const QUERY_CACHE_KEY = 'mediamack.query-cache';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidInfiniteData(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.pages) && Array.isArray(value.pageParams);
}

/**
 * TanStack Query reads `data.pages.length` inside its own observer before the
 * app's `asArray()` guards run. A stale or partially written persisted query
 * can therefore crash the Messages screen on hydration. Drop malformed
 * infinite-query entries so the affected screen simply refetches instead.
 */
function sanitizePersistedClient(value: unknown): PersistedClient | undefined {
  if (!isRecord(value) || !isRecord(value.clientState)) return undefined;
  if (!Array.isArray(value.clientState.queries)) return undefined;

  const queries = value.clientState.queries.filter((entry) => {
    if (!isRecord(entry) || !isRecord(entry.state)) return false;
    if (entry.queryType !== 'infinite') return true;
    return isValidInfiniteData(entry.state.data);
  });

  return {
    ...(value as unknown as PersistedClient),
    clientState: {
      ...value.clientState,
      queries,
      mutations: Array.isArray(value.clientState.mutations) ? value.clientState.mutations : [],
    },
  } as PersistedClient;
}

/** Synchronous TanStack Query persister backed by MMKV. */
export const mmkvPersister: Persister = {
  persistClient: (client: PersistedClient) => {
    try {
      mmkv.set(QUERY_CACHE_KEY, JSON.stringify(client));
    } catch {
      // Cache persistence is best-effort; never break the UI because of it.
    }
  },
  restoreClient: () => {
    try {
      const raw = mmkv.getString(QUERY_CACHE_KEY);
      if (!raw) return undefined;
      return sanitizePersistedClient(JSON.parse(raw) as unknown);
    } catch {
      return undefined;
    }
  },
  removeClient: () => {
    try {
      mmkv.delete(QUERY_CACHE_KEY);
    } catch {
      // Ignore.
    }
  },
};
