/**
 * Single in-app bus for `mediamack://auth` callbacks.
 *
 * WebBrowser can resolve an auth session while the OS also emits a deep link
 * for the same URL. Publishing through this bus makes sure a callback is only
 * delivered once for a given URL, and keeps it until the login screen can
 * receive it.
 */

import { parseAuthCallbackUrl, type AuthCallbackResult } from './unifiedAuth';

export type AuthCallbackListener = (result: AuthCallbackResult) => void | Promise<void>;

const listeners = new Set<AuthCallbackListener>();
let pendingResult: AuthCallbackResult | null = null;
let deliveredUrls: string[] = [];

/** Keep the bus small; a new login attempt clears this anyway. */
const MAX_REMEMBERED_URLS = 12;

function deliver(listener: AuthCallbackListener, result: AuthCallbackResult): void {
  try {
    const outcome = listener(result);
    if (outcome && typeof (outcome as Promise<void>).catch === 'function') {
      void (outcome as Promise<void>).catch(() => undefined);
    }
  } catch {
    // A broken listener must not prevent other listeners from receiving it.
  }
}

/**
 * Parses and publishes an auth callback URL. The first publish wins: repeats
 * of the same URL (WebBrowser result + global Linking event) are ignored.
 */
export function publishAuthCallbackUrl(url: string): AuthCallbackResult | null {
  if (!url) return null;
  const result = parseAuthCallbackUrl(url);
  if (!result) return null;
  if (deliveredUrls.includes(url)) return null;

  deliveredUrls.push(url);
  if (deliveredUrls.length > MAX_REMEMBERED_URLS) deliveredUrls.shift();

  if (listeners.size === 0) {
    pendingResult = result;
    return result;
  }

  for (const listener of Array.from(listeners)) {
    deliver(listener, result);
  }
  return result;
}

/** Subscribes to callbacks and immediately receives anything still pending. */
export function subscribeAuthCallbacks(listener: AuthCallbackListener): () => void {
  listeners.add(listener);
  if (pendingResult) {
    const result = pendingResult;
    pendingResult = null;
    deliver(listener, result);
  }
  return () => {
    listeners.delete(listener);
  };
}

/** Drops stale callbacks and URL de-duplication before a new login attempt. */
export function clearPendingAuthCallbacks(): void {
  pendingResult = null;
  deliveredUrls = [];
}
