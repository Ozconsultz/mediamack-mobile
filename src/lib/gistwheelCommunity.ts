/** Typed client for Gistwheel spaces, Jetonomy topics and native topic actions. */

import { ensureBridgeToken } from './bridge';
import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';

const NS = '/gistwheel-bridge/v1';

export interface CommunityAuthor {
  id?: number | string;
  name?: string;
  displayName?: string;
  avatarUrl?: string;
  [key: string]: unknown;
}

export interface CommunitySpace {
  id: number;
  slug: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  coverUrl?: string;
  memberCount?: number;
  postCount?: number;
  visibility?: string;
  isJoined?: boolean;
  url?: string;
  [key: string]: unknown;
}

export interface CommunityTopic {
  id: number;
  title?: string;
  content?: string;
  contentHtml?: string;
  author?: CommunityAuthor;
  createdAt?: string;
  updatedAt?: string;
  counts?: Record<string, unknown>;
  viewerState?: Record<string, unknown>;
  link?: string;
  space?: { id?: number; slug?: string; name?: string };
  isPinned?: boolean;
  isAnonymous?: boolean;
  [key: string]: unknown;
}

export interface CommunityReply extends CommunityTopic {
  topicId?: number;
  parentId?: number;
}

export interface CommunityCollection<T> {
  items: T[];
  nextCursor?: string;
  hasMore: boolean;
  page?: number;
  total?: number;
  source?: string;
}

export interface ResolvedCommunityTopic {
  topicId: number;
  spaceId?: number;
  spaceSlug?: string;
  topicSlug?: string;
  url?: string;
  canOpenNative: boolean;
}

export interface ResolveCommunityTopicInput {
  url?: string;
  postId?: number | string;
  slug?: string;
}

interface BridgeRequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  signal?: AbortSignal;
}

async function bridgeRequest<T>(
  path: string,
  { method = 'GET', query, body, signal }: BridgeRequestOptions = {},
): Promise<T> {
  const ready = await ensureBridgeToken();
  if (!ready) throw new Error('Connect your Gistwheel account to use community features.');
  return requestData<T>({
    path: `${NS}${path}`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    auth: true,
    method,
    query,
    body,
    signal,
  });
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string' || typeof value === 'number') {
    const result = String(value).trim();
    return result || undefined;
  }
  const nested = record(value);
  for (const key of ['rendered', 'text', 'value', 'html']) {
    if (typeof nested[key] === 'string' && nested[key].trim()) return nested[key].trim();
  }
  return undefined;
}

function id(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  const valueText = text(value);
  if (!valueText || !/^\d+$/.test(valueText)) return undefined;
  const parsed = Number(valueText);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function pickCollection(payload: unknown, keys: string[]): unknown[] {
  const root = record(payload);
  for (const key of keys) {
    if (Array.isArray(root[key])) return root[key] as unknown[];
  }
  const data = record(root.data);
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key] as unknown[];
  }
  if (Array.isArray(payload)) return payload;
  return [];
}

function first<T = unknown>(source: Record<string, unknown>, keys: string[]): T | undefined {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') {
      return source[key] as T;
    }
  }
  return undefined;
}

function normalizeAuthor(value: unknown): CommunityAuthor | undefined {
  if (typeof value === 'string' || typeof value === 'number') {
    const label = text(value);
    return label ? { displayName: label, name: label } : undefined;
  }

  const source = record(value);
  if (Object.keys(source).length === 0) return undefined;
  const authorId = id(
    first(source, [
      'id',
      'user_id',
      'member_id',
      'userId',
      'author_id',
      'user.id',
      'member.id',
    ]),
  );
  const firstName = text(first(source, ['firstName', 'first_name', 'given_name']));
  const lastName = text(first(source, ['lastName', 'last_name', 'family_name']));
  const combined = [firstName, lastName].filter(Boolean).join(' ');
  const name =
    text(
      first(source, [
        'displayName',
        'display_name',
        'display',
        'name',
        'username',
        'user_name',
        'user_login',
        'user_nicename',
        'nickname',
        'fullName',
        'full_name',
        'author.displayName',
        'author.display_name',
        'author.name',
        'user.displayName',
        'user.name',
      ]),
    ) || combined;
  const avatarUrl = text(
    first(source, [
      'avatarUrl',
      'avatar_url',
      'avatar',
      'image',
      'photo',
      'profileImage',
      'profile_image',
      'user.avatarUrl',
      'avatar.urls.full',
    ]),
  );
  const result: CommunityAuthor = { ...source };
  if (authorId !== undefined) result.id = authorId;
  if (name) {
    result.displayName = name;
    result.name ??= name;
  }
  if (avatarUrl) result.avatarUrl = avatarUrl;
  return result;
}

export function normalizeCommunitySpace(value: unknown): CommunitySpace | undefined {
  const source = record(value);
  const spaceId = id(first(source, ['id', 'space_id']));
  if (spaceId === undefined) return undefined;
  const slug = text(first(source, ['slug', 'space_slug'])) ?? String(spaceId);
  const name = text(first(source, ['name', 'title'])) ?? slug;
  return {
    ...source,
    id: spaceId,
    slug,
    name,
    description: text(first(source, ['description', 'content'])),
    avatarUrl: text(first(source, ['avatarUrl', 'avatar_url', 'icon', 'image'])),
    coverUrl: text(first(source, ['coverUrl', 'cover_url', 'cover'])),
    memberCount: id(first(source, ['memberCount', 'member_count', 'members_count'])),
    postCount: id(first(source, ['postCount', 'post_count', 'posts_count'])),
    visibility: text(first(source, ['visibility', 'type'])),
    isJoined: Boolean(first(source, ['isJoined', 'is_joined', 'is_member', 'joined'])),
    url: text(first(source, ['url', 'permalink'])),
  };
}

export function normalizeCommunityTopic(value: unknown): CommunityTopic | undefined {
  const source = record(value);
  const topicId = id(first(source, ['id', 'topicId', 'topic_id', 'post_id']));
  if (topicId === undefined) return undefined;

  const spaceSource = record(first(source, ['space', 'jetonomy_space']));
  const spaceId = id(first(source, ['spaceId', 'space_id'])) ?? id(first(spaceSource, ['id']));
  const spaceSlug = text(first(source, ['spaceSlug', 'space_slug'])) ?? text(first(spaceSource, ['slug']));
  const spaceName = text(first(spaceSource, ['name', 'title']));

  const topic: CommunityTopic = {
    ...source,
    id: topicId,
    title: text(first(source, ['title', 'subject'])),
    content: text(
      first(source, ['content', 'message', 'body', 'description', 'excerpt', 'text']),
    ),
    contentHtml: text(first(source, ['contentHtml', 'content_html', 'html'])),
    author: normalizeAuthor(
      first(source, [
        'author',
        'user',
        'member',
        'sender',
        'author_name',
        'displayName',
        'display_name',
      ]),
    ),
    createdAt: text(first(source, ['createdAt', 'created_at', 'created_at_gmt', 'date'])),
    updatedAt: text(first(source, ['updatedAt', 'updated_at'])),
    counts: record(first(source, ['counts', 'stats'])),
    viewerState: record(first(source, ['viewerState', 'viewer_state', 'viewer'])),
    link: text(first(source, ['link', 'url', 'permalink'])),
    isPinned: Boolean(first(source, ['isPinned', 'is_pinned', 'pinned'])),
    isAnonymous: Boolean(first(source, ['isAnonymous', 'is_anonymous', 'anonymous'])),
  };
  if (spaceId !== undefined || spaceSlug || spaceName) {
    topic.space = { id: spaceId, slug: spaceSlug, name: spaceName };
  }
  return topic;
}

function normalizeCollection<T>(
  payload: unknown,
  keys: string[],
  normalize: (value: unknown) => T | undefined,
): CommunityCollection<T> {
  const root = record(payload);
  const meta = record(root.meta);
  const items = pickCollection(payload, keys)
    .map(normalize)
    .filter((item): item is T => Boolean(item));
  const nextCursor =
    text(first(root, ['nextCursor', 'next_cursor', 'cursor_next'])) ??
    text(first(meta, ['cursor_next', 'next_cursor', 'nextCursor']));
  const hasMore = Boolean(
    first(root, ['hasMore', 'has_more']) ?? first(meta, ['has_more', 'hasMore']) ?? nextCursor,
  );
  return {
    items,
    nextCursor,
    hasMore,
    page: id(first(root, ['page', 'paged'])),
    total: id(first(root, ['total', 'count'])),
    source: text(first(root, ['source'])),
  };
}

export async function getCommunitySpaces({
  search,
  cursor,
  page,
  perPage = 20,
  signal,
}: {
  search?: string;
  cursor?: string;
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
} = {}): Promise<CommunityCollection<CommunitySpace>> {
  const payload = await bridgeRequest<unknown>('/spaces', {
    query: { search, cursor, page, per_page: perPage },
    signal,
  });
  return normalizeCollection(payload, ['items', 'spaces', 'results'], normalizeCommunitySpace);
}

/**
 * Spaces the signed-in viewer can post in. The upstream composer picker only
 * returns spaces where the member actually has create-post permission.
 */
export async function getComposerSpaces({
  search,
  page,
  perPage = 100,
  signal,
}: {
  search?: string;
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
} = {}): Promise<CommunityCollection<CommunitySpace>> {
  const payload = await bridgeRequest<unknown>('/spaces/composer', {
    query: { search, page, per_page: perPage },
    signal,
  });
  return normalizeCollection(payload, ['items', 'spaces', 'results'], (value) => {
    const space = normalizeCommunitySpace(value);
    if (!space) return undefined;
    const source = record(value);
    return {
      ...space,
      postableByMe: source.postableByMe !== false && source.postable_by_me !== false,
    };
  });
}

export async function getSpaceTopics(
  slug: string,
  {
    sort,
    cursor,
    page,
    perPage = 20,
    signal,
  }: { sort?: string; cursor?: string; page?: number; perPage?: number; signal?: AbortSignal } = {},
): Promise<CommunityCollection<CommunityTopic>> {
  const payload = await bridgeRequest<unknown>(`/spaces/${encodeURIComponent(slug)}/topics`, {
    query: { sort, cursor, page, per_page: perPage },
    signal,
  });
  return normalizeCollection(payload, ['items', 'topics', 'results'], normalizeCommunityTopic);
}

/** Validates a website URL/post ID through Jetonomy's own oEmbed parser. */
export async function resolveCommunityTopic(
  input: ResolveCommunityTopicInput,
  signal?: AbortSignal,
): Promise<ResolvedCommunityTopic | undefined> {
  const payload = await bridgeRequest<unknown>('/topics/resolve', {
    method: 'POST',
    body: {
      url: input.url,
      postId: id(input.postId),
      slug: input.slug,
    },
    signal,
  });
  const root = record(payload);
  const topicId = id(first(root, ['topicId', 'topic_id', 'id']));
  if (topicId === undefined) return undefined;
  return {
    topicId,
    spaceId: id(first(root, ['spaceId', 'space_id'])),
    spaceSlug: text(first(root, ['spaceSlug', 'space_slug'])),
    topicSlug: text(first(root, ['topicSlug', 'topic_slug'])),
    url: text(first(root, ['url', 'link'])),
    canOpenNative: root.canOpenNative !== false,
  };
}

export async function getCommunityTopic(
  topicId: number,
  signal?: AbortSignal,
): Promise<CommunityTopic | undefined> {
  const payload = await bridgeRequest<unknown>(`/topics/${topicId}`, { signal });
  const root = record(payload);
  return normalizeCommunityTopic(first(root, ['topic', 'post', 'data']) ?? payload);
}

export async function getTopicReplies(
  topicId: number,
  {
    sort = 'oldest',
    limit,
    offset,
    after,
    cursor,
    signal,
  }: {
    sort?: 'oldest' | 'newest' | 'best' | string;
    limit?: number;
    offset?: number;
    after?: number;
    cursor?: string;
    signal?: AbortSignal;
  } = {},
): Promise<CommunityCollection<CommunityReply>> {
  const payload = await bridgeRequest<unknown>(`/topics/${topicId}/replies`, {
    query: { sort, limit, per_page: limit, offset, after, cursor },
    signal,
  });
  return normalizeCollection(payload, ['items', 'replies', 'results'], (value) => {
    const topic = normalizeCommunityTopic(value);
    if (!topic) return undefined;
    const source = record(value);
    return {
      ...topic,
      topicId: id(first(source, ['topicId', 'topic_id'])) ?? topicId,
      parentId: id(first(source, ['parentId', 'parent_id'])),
    };
  });
}

export async function createCommunityTopic(input: {
  spaceSlug?: string;
  spaceId?: number;
  title?: string;
  content: string;
  type?: string;
  tags?: string[];
  isAnonymous?: boolean;
  isPrivate?: boolean;
}): Promise<CommunityTopic | undefined> {
  const payload = await bridgeRequest<unknown>('/topics', {
    method: 'POST',
    body: {
      space_slug: input.spaceSlug,
      space_id: input.spaceId,
      space: input.spaceSlug,
      title: input.title,
      content: input.content,
      type: input.type,
      tags: input.tags,
      is_anonymous: input.isAnonymous,
      is_private: input.isPrivate,
    },
  });
  const root = record(payload);
  return normalizeCommunityTopic(first(root, ['topic', 'post', 'data', 'item']) ?? payload);
}

export async function replyToCommunityTopic(
  topicId: number,
  input: { content: string; parentId?: number; isAnonymous?: boolean; isPrivate?: boolean },
): Promise<CommunityReply | undefined> {
  // Jetonomy requires parent_id >= 1 when present; omit it for top-level replies.
  const parentId = id(input.parentId);
  const payload = await bridgeRequest<unknown>(`/topics/${topicId}/reply`, {
    method: 'POST',
    body: {
      content: input.content,
      ...(parentId && parentId > 0 ? { parent_id: parentId } : {}),
      is_anonymous: input.isAnonymous,
      is_private: input.isPrivate,
    },
  });
  const root = record(payload);
  const topic = normalizeCommunityTopic(first(root, ['reply', 'topic', 'data', 'item']) ?? payload);
  if (!topic) return undefined;
  return { ...topic, topicId, parentId: input.parentId };
}

export interface TopicVoteState {
  viewerVote?: number | null;
  score?: number;
}

function normalizeVoteState(payload: unknown, fallback: -1 | 0 | 1): TopicVoteState {
  const root = record(payload);
  const state = record(root.viewerState ?? root.viewer_state);
  const viewerSource = first(root, ['viewerVote', 'viewer_vote', 'userVote', 'user_vote']);
  const nestedSource = first(state, ['viewerVote', 'viewer_vote', 'userVote', 'user_vote', 'myVote', 'my_vote']);
  const rawVote = viewerSource ?? nestedSource ?? fallback;
  const score = id(first(root, ['score', 'vote_score', 'votes']));
  return {
    viewerVote: typeof rawVote === 'number' ? rawVote : id(rawVote) ?? fallback,
    score,
  };
}

export async function voteCommunityTopic(
  topicId: number,
  value: 1 | -1,
): Promise<TopicVoteState> {
  const payload = await bridgeRequest<unknown>(`/topics/${topicId}/vote`, {
    method: 'POST',
    body: { value },
  });
  return normalizeVoteState(payload, value);
}

export async function unvoteCommunityTopic(topicId: number): Promise<TopicVoteState> {
  const payload = await bridgeRequest<unknown>(`/topics/${topicId}/vote`, { method: 'DELETE' });
  return normalizeVoteState(payload, 0);
}

/** The viewer's current vote: 1, -1 or 0. */
export function topicViewerVote(topic: CommunityTopic): 0 | 1 | -1 {
  const state = record(topic.viewerState);
  const raw = first(state, ['viewerVote', 'viewer_vote', 'userVote', 'user_vote', 'myVote', 'my_vote']);
  const parsed = typeof raw === 'number' ? raw : id(raw);
  return parsed === 1 || parsed === -1 ? parsed : 0;
}

export async function joinCommunitySpace(spaceId: number, leave = false): Promise<void> {
  await bridgeRequest(`/spaces/${spaceId}/join`, { method: 'POST', body: { leave } });
}

export function topicReplyCount(topic: CommunityTopic): number {
  return id(first(topic.counts ?? {}, ['replies', 'reply_count', 'comments', 'comment_count'])) ?? 0;
}

export function topicVoteCount(topic: CommunityTopic): number {
  const raw = first(topic.counts ?? {}, ['votes', 'vote_score', 'vote_count', 'votes_count', 'score', 'upvotes']);
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

export function topicUrls(topic: CommunityTopic): { website?: string } {
  return { website: text(topic.link) };
}

export function spacesToList(payload: unknown): CommunitySpace[] {
  return array(pickCollection(payload, ['items', 'spaces', 'results']))
    .map(normalizeCommunitySpace)
    .filter((space): space is CommunitySpace => Boolean(space));
}
