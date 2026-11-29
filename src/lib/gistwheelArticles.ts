/** Native article list/detail from the Gistwheel WordPress site. */

import { GISTWHEEL_SITE_URL } from './gistwheelFeed';
import { mmkv } from './mmkv';
import type { WPPost } from './types';

const API_ROOT = `${GISTWHEEL_SITE_URL}/wp-json`;

const ROUTE_CACHE_KEY = 'mediamack.gistwheel-route-cache';
const POSITIVE_TTL_MS = 24 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

/** URL path prefixes that belong to BuddyNext/Jetonomy, not WP articles. */
const NON_ARTICLE_SEGMENTS = new Set([
  'activity',
  'activities',
  'community',
  'forums',
  'groups',
  'members',
  'messages',
  'notifications',
  'profile',
  'spaces',
  'space',
  'topics',
  'topic',
  'wp-admin',
  'wp-content',
  'wp-json',
]);

export interface GistwheelArticleQuery {
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
}

/** A validated native article route. Never derived from raw feed IDs alone. */
export interface GistwheelArticleRoute {
  id: number;
  slug?: string;
  permalink?: string;
  via: 'id' | 'slug';
}

/**
 * Raw hints from a feed card. Every hint is untrusted until WP REST confirms
 * that it points at a real WordPress post.
 */
export interface GistwheelArticleCandidate {
  postId?: number | string | null;
  wpPostId?: number | string | null;
  slug?: string;
  url?: string;
  linkUrl?: string;
}

interface ArticleRef {
  id?: number | string;
  slug?: string;
  link?: string;
}

interface RouteCacheEntry {
  route: GistwheelArticleRoute | null;
  checkedAt: number;
}

let memoryCache: Map<string, RouteCacheEntry> | undefined;
const inFlight = new Map<string, Promise<GistwheelArticleRoute | null>>();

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

/**
 * Verifies that an ID refers to a real Gistwheel WordPress post. Results are
 * cached (including 404s) so dead feed IDs are not retried on every render.
 */
export async function isWordPressArticleId(id: number, signal?: AbortSignal): Promise<boolean> {
  return Boolean(await resolveArticleId(id, signal));
}

/**
 * Resolves a feed card to a native article route. Community-only discussions
 * return `null` so callers can fall back to the external community URL.
 */
export async function resolveGistwheelArticleRoute(
  candidate: GistwheelArticleCandidate,
  signal?: AbortSignal,
): Promise<GistwheelArticleRoute | null> {
  if (signal?.aborted) return null;

  const ids: number[] = [];
  for (const raw of [candidate.wpPostId, candidate.postId]) {
    const id = positiveId(raw);
    if (id && !ids.includes(id)) ids.push(id);
  }
  for (const id of ids) {
    const route = await resolveArticleId(id, signal);
    if (signal?.aborted) return null;
    if (route) return route;
  }

  const slugs: string[] = [];
  for (const raw of [candidate.slug, slugFromUrl(candidate.url), slugFromUrl(candidate.linkUrl)]) {
    const slug = normalizeSlug(raw);
    if (slug && !slugs.some((existing) => existing.toLowerCase() === slug.toLowerCase())) {
      slugs.push(slug);
    }
  }
  for (const slug of slugs) {
    const route = await resolveArticleSlug(slug, signal);
    if (signal?.aborted) return null;
    if (route) return route;
  }

  return null;
}

async function resolveArticleId(id: number, signal?: AbortSignal): Promise<GistwheelArticleRoute | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  return resolveCached(`id:${id}`, async () => {
    const payload = await fetchJson(`${API_ROOT}/wp/v2/posts/${id}?_embed=1`, signal);
    return toRoute(isRecord(payload) ? payload : null, 'id');
  }, signal);
}

async function resolveArticleSlug(slug: string, signal?: AbortSignal): Promise<GistwheelArticleRoute | null> {
  const normalized = normalizeSlug(slug);
  if (!normalized) return null;
  return resolveCached(`slug:${normalized.toLowerCase()}`, async () => {
    const url = new URL(`${API_ROOT}/wp/v2/posts`);
    url.searchParams.set('slug', normalized);
    url.searchParams.set('_fields', 'id,slug,link');
    const payload = await fetchJson(url.toString(), signal);
    if (!Array.isArray(payload)) return null;
    const first = payload.find((entry) => isRecord(entry));
    return toRoute(isRecord(first) ? first : null, 'slug');
  }, signal);
}

async function resolveCached(
  key: string,
  loader: () => Promise<GistwheelArticleRoute | null>,
  signal?: AbortSignal,
): Promise<GistwheelArticleRoute | null> {
  const cached = cachedRoute(key);
  if (cached !== undefined) return cached;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const task = loader()
    .then((route) => {
      if (!signal?.aborted) storeRoute(key, route);
      return route;
    })
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, task);
  return task;
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function toRoute(ref: ArticleRef | null, via: GistwheelArticleRoute['via']): GistwheelArticleRoute | null {
  const id = positiveId(ref?.id);
  if (!id) return null;
  return {
    id,
    slug: typeof ref?.slug === 'string' && ref.slug.trim() ? ref.slug : undefined,
    permalink: typeof ref?.link === 'string' && ref.link.trim() ? ref.link : undefined,
    via,
  };
}

function positiveId(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : undefined;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

function normalizeSlug(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const slug = value.trim().replace(/^\/+|\/+$/g, '');
  return slug && /^[a-z0-9][a-z0-9_-]*$/i.test(slug) ? slug : undefined;
}

function slugFromUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (!/(^|\.)gistwheel\.com$/i.test(url.hostname)) return undefined;
    const segments = url.pathname.split('/').filter(Boolean);
    const first = segments[0]?.toLowerCase() ?? '';
    if (NON_ARTICLE_SEGMENTS.has(first)) return undefined;
    return normalizeSlug(segments[segments.length - 1]);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getRouteCache(): Map<string, RouteCacheEntry> {
  if (!memoryCache) {
    const restored = new Map<string, RouteCacheEntry>();
    try {
      const raw = mmkv.getString(ROUTE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, RouteCacheEntry>;
        Object.entries(parsed).forEach(([key, entry]) => {
          if (entry && typeof entry.checkedAt === 'number' && 'route' in entry) {
            restored.set(key, entry);
          }
        });
      }
    } catch {
      // Cache is best-effort; continue with an empty memory cache.
    }
    memoryCache = restored;
  }
  return memoryCache;
}

function cachedRoute(key: string): GistwheelArticleRoute | null | undefined {
  const cache = getRouteCache();
  const entry = cache.get(key);
  if (!entry) return undefined;
  const ttl = entry.route ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS;
  if (Date.now() - entry.checkedAt > ttl) {
    cache.delete(key);
    return undefined;
  }
  return entry.route;
}

function storeRoute(key: string, route: GistwheelArticleRoute | null): void {
  const cache = getRouteCache();
  cache.set(key, { route, checkedAt: Date.now() });
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = Array.from(cache.keys()).slice(0, cache.size - MAX_CACHE_ENTRIES);
    oldest.forEach((oldKey) => cache.delete(oldKey));
  }
  try {
    mmkv.set(ROUTE_CACHE_KEY, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    // Never break routing because persistence failed.
  }
}
