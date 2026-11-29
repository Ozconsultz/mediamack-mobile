import { Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

/** Opens an external URL in the platform browser, never inside a WebView. */
export async function openExternalUrl(raw: string): Promise<boolean> {
  const url = safeWebUrl(raw);
  if (!url) return false;

  try {
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Returns only plain http(s) URLs. Relative URLs, script/custom schemes and
 * URLs carrying Basic Auth credentials are rejected: an external browser
 * prompt must never be mistaken for the app's own sign-in form.
 */
export function safeWebUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  if (!value || /[\u0000-\u001F\u007F]/.test(value)) return undefined;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    if (!parsed.hostname) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}
