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

/** Returns only safe http(s) URLs; relative or script URLs are rejected. */
export function safeWebUrl(raw: string): string | undefined {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}
