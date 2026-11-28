/** Native article list/detail from the Gistwheel WordPress site. */

import { GISTWHEEL_SITE_URL } from './gistwheelFeed';
import type { WPPost } from './types';

const API_ROOT = `${GISTWHEEL_SITE_URL}/wp-json`;

export interface GistwheelArticleQuery {
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
}

export async function getGistwheelArticles({
  page = 1,
  perPage = 8,
  signal,
}: GistwheelArticleQuery = {}): Promise<WPPost[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const url = new URL(`${API_ROOT}/wp/v2/posts`);
    url.searchParams.set('_embed', '1');
    url.searchParams.set('page', String(page));
    url.searchParams.set('per_page', String(Math.min(Math.max(perPage, 1), 30)));
    url.searchParams.set('orderby', 'date');
    url.searchParams.set('order', 'desc');

    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`Gistwheel articles failed (${response.status})`);
    }
    if (!Array.isArray(payload)) {
      throw new Error('Gistwheel returned an invalid article list.');
    }
    return payload as WPPost[];
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/**
 * Verifies that an ID refers to a Gistwheel WordPress post. Community topic
 * IDs (e.g. Jetonomy discussions) must not be treated as WP post IDs.
 */
export async function isWordPressArticleId(id: number, signal?: AbortSignal): Promise<boolean> {
  if (!Number.isFinite(id) || id <= 0) return false;
  try {
    return Boolean(await getGistwheelArticleById(id, signal));
  } catch {
    return false;
  }
}

export async function getGistwheelArticleById(id: number, signal?: AbortSignal): Promise<WPPost | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const response = await fetch(`${API_ROOT}/wp/v2/posts/${id}?_embed=1`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    return payload && typeof payload === 'object' ? (payload as WPPost) : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
