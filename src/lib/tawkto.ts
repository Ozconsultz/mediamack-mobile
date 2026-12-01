import { openExternalUrl } from '@/lib/browser';
import { TAWK_TO_CHAT_ID } from '@/config';

/**
 * Tawk.to live chat helpers.
 *
 * The chat room is resolved per build through the app `extra` configuration so
 * each environment can point at its own Tawk.to room without shipping code
 * changes. The room can be a bare Tawk.to room id (for example `abc123def456`),
 * a Tawk.to embed identifier pair in the shape used by the embed script
 * (`https://embed.tawk.to/<accountKey>/<widgetId>`), a plain tawk.to deep link,
 * or a raw embed snippet / script source that was pasted before the widget room
 * was split out.
 *
 * The direct chat page is opened in the platform browser. The embed script URL
 * is intentionally never opened on its own because it only returns JavaScript.
 */

/** Captures the chat room path that follows a tawk.to (embed) host. */
const TAWK_ROOM_PATTERN = /(?:https?:\/\/)?(?:www\.)?(?:embed\.)?tawk\.to[\/:]([^?'"`\s<>]+)/i;

/** Strips script suffixes, queries, fragments and slashes from a room path. */
function cleanRoomPath(value: string): string {
  const path = value.split(/[?#]/, 1)[0].trim();
  const withoutScript = path.replace(/\.js$/i, '');
  return withoutScript.replace(/^\/+/, '').replace(/\/+$/, '');
}

/** Returns the direct Tawk.to chat page for a room id or embed snippet. */
export function tawkToChatUrl(chatId: string = TAWK_TO_CHAT_ID): string {
  const raw = chatId.trim();
  if (!raw) return '';

  const match = raw.match(TAWK_ROOM_PATTERN);
  const roomPath = cleanRoomPath(match ? match[1] : raw);
  const parts = roomPath.split('/').filter((part) => part.length > 0);
  if (parts.length === 0) return '';

  if (parts[0].toLowerCase() === 'chat') parts.shift();
  if (parts.length === 0) return '';

  // A single room id keeps the legacy direct-link format. Embed identifiers
  // and /chat/ URLs use Tawk's HTML chat page, not its JavaScript embed source.
  if (parts.length === 1) {
    return `https://tawk.to/${encodeURIComponent(parts[0])}`;
  }

  try {
    const room = parts.map((part) => encodeURIComponent(part)).join('/');
    return new URL(`https://tawk.to/chat/${room}?layout=modern`).toString();
  } catch {
    return '';
  }
}

/** Opens the Tawk.to live chat page in the platform browser. */
export async function openTawkToChat(chatId: string = TAWK_TO_CHAT_ID): Promise<boolean> {
  const url = tawkToChatUrl(chatId);
  if (!url) return false;
  return openExternalUrl(url);
}
