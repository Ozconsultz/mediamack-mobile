import { openExternalUrl } from '@/lib/browser';
import { TAWK_TO_CHAT_ID } from '@/config';

/**
 * Tawk.to live chat helpers.
 *
 * The chat room is resolved per build through the app `extra` configuration so
 * each environment can point at its own Tawk.to room without shipping code
 * changes. The widget itself is opened in the platform browser, which is the
 * supported host for the Tawk.to live chat script.
 */

/** Returns the absolute Tawk.to chat URL for a room id. */
export function tawkToChatUrl(chatId: string = TAWK_TO_CHAT_ID): string {
  const id = chatId.trim();
  if (!id) return '';
  try {
    const parsed = new URL(`https://tawk.to/${id}`);
    return parsed.toString();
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
