/** Public community feed from gistwheel.com. */

export const GISTWHEEL_SITE_URL = 'https://gistwheel.com';
export const GISTWHEEL_API_ROOT = `${GISTWHEEL_SITE_URL}/wp-json`;

export interface GistwheelFeedLinkMeta {
  title?: string;
  description?: string;
  image?: string;
  thumbnail?: string;
  url?: string;
  /** Raw upstream reference. It is NOT trusted as a WordPress post ID. */
  post_id?: number | string | null;
  /** Explicit WordPress post ID when the upstream provides one. */
  wp_post_id?: number | string | null;
  /** WordPress post slug when the upstream provides one. */
  slug?: string;
}

export interface GistwheelFeedAuthor {
  id?: number;
  display_name?: string;
  avatar_url?: string;
}

export interface GistwheelFeedItem {
  id: number;
  type?: string;
  /** Feed origin, e.g. `wordpress` for native posts or `community` for discussions. */
  source?: string;
  /** Item flavor, e.g. `article`, `discussion`, `topic`. */
  kind?: string;
  /** Optional upstream slug; validated against WP REST before native routing. */
  slug?: string;
  content?: string;
  content_html?: string;
  link_url?: string;
  link_meta?: GistwheelFeedLinkMeta;
  author?: GistwheelFeedAuthor;
  reaction_count?: number;
  comment_count?: number;
  share_count?: number;
  is_pinned?: number | boolean;
  is_announcement?: number | boolean;
  created_at?: string;
  created_at_gmt?: string;
  privacy?: string;
  space_type?: string;
}

export interface GistwheelFeedQuery {
  cursor?: string;
  perPage?: number;
  signal?: AbortSignal;
}

export interface GistwheelFeedPage {
  items: GistwheelFeedItem[];
  nextCursor?: string;
}

function messageFromPayload(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const message = (payload as Record<string, unknown>).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

export async function getGistwheelFeed({
  cursor,
  perPage = 12,
  signal,
}: GistwheelFeedQuery = {}): Promise<GistwheelFeedPage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const url = new URL(`${GISTWHEEL_API_ROOT}/buddynext/v1/feed/explore`);
    url.searchParams.set('per_page', String(Math.min(Math.max(perPage, 1), 50)));
    if (cursor) url.searchParams.set('cursor', cursor);

    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(messageFromPayload(payload, `Gistwheel feed failed (${response.status})`));
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('Gistwheel returned an invalid feed response.');
    }

    const record = payload as Record<string, unknown>;
    const items = Array.isArray(record.items)
      ? (record.items.filter((item) => item && typeof item === 'object') as GistwheelFeedItem[])
      : [];
    const nextCursor =
      typeof record.next_cursor === 'string' && record.next_cursor.trim()
        ? record.next_cursor
        : undefined;

    return { items, nextCursor };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
