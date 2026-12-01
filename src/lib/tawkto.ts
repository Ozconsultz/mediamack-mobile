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
 * The widget itself is opened in the platform browser, which is the supported
 * host for the Tawk.to live chat script.
 */

/** Captures the chat room path that follows a tawk.to (embed) host. */
const TAWK_ROOM_PATTERN = /(?:https?:\/\/)?(?:www\.)?(?:embed\.)?tawk\.to[\/:]([^?'"`\s<>]+)/i;

/** Strips script suffixes, queries, fragments and slashes from a room path. */
function cleanRoomPath(value: string): string {
  const path = value.split(/[?#]/, 1)[0].trim();
  const withoutScript = path.replace(/\.js$/i, '');
  return withoutScript.replace(/^\/+/, '').replace(/\/+$/, '');
}

/** Returns the absolute Tawk.to chat URL for a room id. */
export function tawkToChatUrl(chatId: string = TAWK_TO_CHAT_ID): string {
  const raw = chatId.trim();
  if (!raw) return '';

  const match = raw.match(TAWK_ROOM_PATTERN);
  const roomPath = cleanRoomPath(match ? match[1] : raw);
  const parts = roomPath.split('/').filter((part) => part.length > 0);
  if (parts.length === 0) return '';

  // Bare `<accountKey>/<widgetId>` pairs belong to the widget host, while a
  // single-segment value is a bare Tawk.to room id. Values that already carried
  // a tawk.to host keep that host, so embed snippets and script sources always
  // resolve to the chat window instead of the raw integration code.
  const embedHost = match ? /embed/i.test(match[0]) : parts.length > 1;
  const base = embedHost ? 'https://embed.tawk.to' : 'https://tawk.to';
  try {
    return new URL(`${base}/${parts.join('/')}`).toString();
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
