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
      return raw ? (JSON.parse(raw) as PersistedClient) : undefined;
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
