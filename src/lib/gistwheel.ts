import { pagination, request, requestData } from './http';
import { stripHtml } from './html';
import { getPosts } from './wp';
import type {
  AppReviewFeedItem,
  CommunityReviewItem,
  EditorialReviewItem,
  Review,
  ReviewAggregate,
  ReviewCriterion,
  ReviewDraft,
  ReviewRequest,
  ReviewSummary,
  ReviewTargetPost,
  WPPost,
} from './types';

const NS = '/gistwheel/v1';
const APP_NS = '/mediamack/v1';

export interface ReviewDetail {
  review: Review;
  aggregate?: ReviewAggregate;
  targetPost?: ReviewTargetPost;
}

export interface ReviewQuery {
  targetPostId?: number;
  entityType?: string;
  userId?: number;
  page?: number;
  perPage?: number;
  search?: string;
  orderBy?: string;
}

export interface AppReviewFeedPage {
  items: AppReviewFeedItem[];
  page: number;
  total: number;
  totalPages: number;
  source: 'companion' | 'fallback';
}

function asNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function plain(value: unknown): string {
  return stripHtml(asString(value)).trim();
}

function categoryNames(value: unknown): string[] {
  return asArray(value)
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      const record = asRecord(entry);
      return asString(record.name ?? record.slug);
    })
    .filter(Boolean);
}

function criteriaFrom(value: unknown): ReviewCriterion[] {
  if (Array.isArray(value)) {
    return value.map((entry) => {
      const record = asRecord(entry);
      return {
        key: asString(record.key),
        label: asString(record.label, asString(record.key)),
        score: asNumber(record.score),
        weight: record.weight === undefined ? undefined : asNumber(record.weight, 1),
      };
    });
  }

  const scores = asRecord(value);
  return Object.entries(scores).map(([key, raw]) => {
    const record = asRecord(raw);
    return {
      key,
      label: asString(record.label, key),
      score: asNumber(record.score),
      weight: record.weight === undefined ? undefined : asNumber(record.weight, 1),
    };
  });
}

function mediaFrom(value: unknown, ids: unknown): Array<{ id: number; url: string }> {
  const items = asArray(value)
    .map((entry) => {
      if (typeof entry === 'string') return { id: 0, url: entry };
      const record = asRecord(entry);
      const url = asString(record.url);
      if (!url) return null;
      return { id: asNumber(record.id), url };
    })
    .filter((entry): entry is { id: number; url: string } => Boolean(entry));

  if (items.length > 0) return items;

  return asArray(ids)
    .map((id) => asNumber(id))
    .filter((id) => id > 0)
    .map((id) => ({ id, url: '' }))
    .filter((entry) => entry.url);
}

function normalizeTargetPost(value: unknown): ReviewTargetPost | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const id = asNumber(record.id ?? record.targetPostId);
  if (!id) return undefined;
  return {
    id,
    slug: asString(record.slug),
    title: plain(record.title),
    excerpt: plain(record.excerpt),
    contentHtml: asString(record.contentHtml ?? record.content_html),
    permalink: asString(record.permalink ?? record.link),
    date: asString(record.date),
    imageUrl: asString(record.imageUrl),
    categories: categoryNames(record.categories),
  };
}

function normalizeCommunityReview(value: unknown): CommunityReviewItem | null {
  const record = asRecord(value);
  const id = asNumber(record.id);
  if (!id) return null;
  const targetPost = normalizeTargetPost(record.targetPost ?? record.target_post);
  const permalink = asString(record.permalink) || targetPost?.permalink || '';

  return {
    ...(record as unknown as Review),
    id,
    kind: 'community',
    target_post_id: asNumber(record.target_post_id ?? record.targetPostId),
    user_id: asNumber(record.user_id),
    rating: asNumber(record.rating),
    review_title: plain(record.review_title ?? record.title),
    review_body: asString(record.review_body ?? record.body),
    status: asString(record.status, 'approved'),
    created_at: asString(record.created_at ?? record.date),
    updated_at: asString(record.updated_at),
    author_name: asString(record.author_name),
    author_avatar: asString(record.author_avatar),
    helpful_count: asNumber(record.helpful_count),
    pros: asArray(record.pros).map((entry) => asString(entry)),
    cons: asArray(record.cons).map((entry) => asString(entry)),
    location: asString(record.location),
    verified_purchase: Boolean(record.verified_purchase),
    source: asString(record.source, 'native'),
    source_id: record.source_id === undefined || record.source_id === null ? null : asString(record.source_id),
    trust_level: record.trust_level === undefined || record.trust_level === null ? null : asString(record.trust_level),
    latitude: record.latitude === undefined || record.latitude === null ? null : asNumber(record.latitude),
    longitude: record.longitude === undefined || record.longitude === null ? null : asNumber(record.longitude),
    permalink,
    media: mediaFrom(record.media, record.media_ids ?? record.mediaIds),
    media_ids: asArray(record.media_ids ?? record.mediaIds).map((entry) => asNumber(entry)),
    criteria: criteriaFrom(record.criteria ?? record.criteria_scores),
    targetPost,
  };
}

function normalizeEditorialItem(value: unknown): EditorialReviewItem | null {
  const record = asRecord(value);
  const targetPostId = asNumber(record.targetPostId ?? record.target_post_id ?? record.id);
  if (!targetPostId) return null;
  const titleValue = record.title;
  const title = plain(
    typeof titleValue === 'object' ? asRecord(titleValue).rendered : titleValue,
  );
  if (!title) return null;
  const excerptValue = record.excerpt;
  const contentValue = record.contentHtml ?? record.content_html ?? record.content;
  const imageFromRecord =
    asString(record.imageUrl ?? record.image_url ?? record.thumbnail) ||
    asString(asRecord(asArray(asRecord(record._embedded)['wp:featuredmedia'])[0]).source_url);
  const aggregate = asRecord(record.aggregate);

  return {
    kind: 'editorial',
    id: asString(record.id, `post-${targetPostId}`),
    targetPostId,
    slug: asString(record.slug),
    title,
    excerpt: plain(typeof excerptValue === 'object' ? asRecord(excerptValue).rendered : excerptValue),
    contentHtml: typeof contentValue === 'object' ? asString(asRecord(contentValue).rendered) : asString(contentValue),
    permalink: asString(record.permalink ?? record.link),
    date: asString(record.date),
    imageUrl: imageFromRecord,
    authorName: asString(record.authorName ?? record.author_name),
    categories: categoryNames(record.categories),
    aggregate: Object.keys(aggregate).length > 0 ? (aggregate as unknown as ReviewAggregate) : undefined,
    rating: record.rating === undefined ? undefined : asNumber(record.rating),
  };
}

function normalizeFeedItem(value: unknown): AppReviewFeedItem | null {
  const record = asRecord(value);
  if (record.kind === 'editorial') return normalizeEditorialItem(record);
  return normalizeCommunityReview(record);
}

export async function getReviews(query: ReviewQuery = {}, signal?: AbortSignal) {
  const response = await request<Review[]>({
    path: `${NS}/reviews`,
    query: {
      target_post_id: query.targetPostId,
      entity_type: query.entityType,
      user_id: query.userId,
      page: query.page ?? 1,
      per_page: query.perPage ?? 10,
      search: query.search,
      orderby: query.orderBy ?? 'created_at',
      order: 'DESC',
    },
    signal,
  });
  const reviews = asArray(response.data)
    .map(normalizeCommunityReview)
    .filter((item): item is CommunityReviewItem => Boolean(item));
  return { reviews, page: query.page ?? 1, ...pagination(response.headers) };
}

/**
 * New companion feed: editorial WordPress reviews plus community reviews.
 * Falls back to existing public endpoints on older companion versions.
 */
export async function getAppReviewFeed(
  page = 1,
  perPage = 10,
  signal?: AbortSignal,
): Promise<AppReviewFeedPage> {
  const response = await request<{ items?: unknown[]; total?: number; totalPages?: number }>({
    path: `${APP_NS}/app/reviews`,
    query: { page, per_page: perPage },
    signal,
  });
  const pageInfo = pagination(response.headers);
  const items = asArray(response.data.items)
    .map(normalizeFeedItem)
    .filter((item): item is AppReviewFeedItem => Boolean(item));

  return {
    items,
    page,
    total: asNumber(response.data.total, pageInfo.total),
    totalPages: asNumber(response.data.totalPages, pageInfo.totalPages),
    source: 'companion',
  };
}

export async function getFallbackReviewFeed({
  categoryId,
  page = 1,
  perPage = 10,
  signal,
}: {
  categoryId: number;
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
}): Promise<AppReviewFeedPage> {
  const [postsResult, reviewsResult] = await Promise.allSettled([
    getPosts({ category: categoryId, page, perPage, orderBy: 'date' }, signal),
    getReviews({ page, perPage }, signal),
  ]);

  const posts = postsResult.status === 'fulfilled' ? postsResult.value : null;
  const reviews = reviewsResult.status === 'fulfilled' ? reviewsResult.value : null;
  if (!posts && !reviews) throw new Error('Reviews could not be loaded.');

  const editorial = (posts?.posts ?? []).map((post) => editorialFromPost(post)).filter(Boolean) as EditorialReviewItem[];
  const community = (reviews?.reviews ?? []) as CommunityReviewItem[];
  const items: AppReviewFeedItem[] = [...editorial, ...community];

  return {
    items,
    page,
    total: (posts?.total ?? 0) + (reviews?.total ?? 0),
    totalPages: Math.max(posts?.totalPages ?? 0, reviews?.totalPages ?? 0),
    source: 'fallback',
  };
}

function editorialFromPost(post: WPPost): EditorialReviewItem | null {
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const terms = post._embedded?.['wp:term']?.flat() ?? [];
  return normalizeEditorialItem({
    id: `post-${post.id}`,
    targetPostId: post.id,
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    contentHtml: post.content,
    permalink: post.link,
    date: post.date,
    imageUrl: media?.source_url,
    categories: terms.map((term) => term.name),
  });
}

/** Full community-review detail from the companion plugin adapter. */
export async function getReviewDetail(id: number, signal?: AbortSignal): Promise<ReviewDetail> {
  const payload = await requestData<{
    review?: unknown;
    aggregate?: ReviewAggregate;
    targetPost?: unknown;
  }>({
    path: `${APP_NS}/app/reviews/${id}`,
    signal,
  });
  const review = normalizeCommunityReview(payload.review);
  if (!review) throw new Error('Review not found.');
  const targetPost = normalizeTargetPost(payload.targetPost ?? review.targetPost);

  return {
    review: targetPost ? { ...review, targetPost, permalink: review.permalink || targetPost.permalink || '' } : review,
    aggregate: payload.aggregate,
    targetPost,
  };
}

export async function getReviewSummary(postId: number, signal?: AbortSignal): Promise<ReviewSummary | null> {
  if (!postId) return null;
  try {
    return await requestData<ReviewSummary>({
      path: `${NS}/reviews/summary/${postId}`,
      signal,
    });
  } catch {
    return null;
  }
}

export async function createReview(draft: ReviewDraft): Promise<Review> {
  return requestData<Review>({
    path: `${NS}/reviews`,
    method: 'POST',
    auth: true,
    body: {
      target_post_id: draft.targetPostId,
      entity_type: draft.entityType ?? 'post',
      rating: draft.rating,
      review_title: draft.title,
      review_body: draft.body,
      media_ids: draft.mediaIds ?? [],
      pros: draft.pros ?? [],
      cons: draft.cons ?? [],
    },
  });
}

export async function voteReview(id: number, vote: 'up' | 'down'): Promise<unknown> {
  return requestData({
    path: `${NS}/reviews/${id}/vote`,
    method: 'POST',
    auth: true,
    body: { vote },
  });
}

export async function getRequests(page = 1): Promise<ReviewRequest[]> {
  return requestData<ReviewRequest[]>({
    path: `${NS}/requests`,
    query: { page, per_page: 50 },
  });
}
