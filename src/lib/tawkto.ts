import { openExternalUrl } from '@/lib/browser';
import { TAWK_TO_CHAT_ID } from '@/config';

/**
 * Tawk.to live chat helpers.
 *
 * The chat room is resolved per build through the app `extra` configuration so
 * each environment can point at its own Tawk.to room without shipping code
 * changes. The room can be a bare Tawk.to room id (for example `abc123def456`)
 * or a Tawk.to embed identifier pair in the shape used by the embed script
 * (`https://embed.tawk.to/<accountKey>/<widgetId>`).
 *
 * The widget itself is opened in the platform browser, which is the supported
 * host for the Tawk.to live chat script.
 */

/** Returns the absolute Tawk.to chat URL for a room id. */
export function tawkToChatUrl(chatId: string = TAWK_TO_CHAT_ID): string {
  const raw = chatId.trim();
  if (!raw) return '';

  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).toString();
    } catch {
      return '';
    }
  }

  const cleaned = raw.replace(/^https?:\/\/(www\.)?tawk\.to\//i, '').replace(/^https?:\/\/(www\.)?embed\.tawk\.to\//i, '').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((part) => part.length > 0);
  const roomPath = parts.join('/');

  if (parts.length > 1) {
    try {
      return new URL(`https://embed.tawk.to/${roomPath}`).toString();
    } catch {
      return '';
    }
  }

  if (parts.length === 0) {
    return '';
  }

  try {
    return new URL(`https://tawk.to/${parts[0]}`).toString();
  } catch {
    return '';
  }
}

/** Opens the Tawk.to live chat room in the platform browser. */
export async function openTawkToChat(chatId: string = TAWK_TO_CHAT_ID): Promise<boolean> {
  const url = tawkToChatUrl(chatId);
  if (!url) return false;
  return openExternalUrl(url);
}
