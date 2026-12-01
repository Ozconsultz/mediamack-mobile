import { ApiError, pagination, request, requestData } from './http';
import { stripHtml } from './html';
import { getPosts } from './wp';
import type {
  AppReviewFeedItem,
  CommunityActivity,
  CommunityActivityItem,
  CommunityLeader,
  CommunityLeaders,
  CommunityReviewItem,
  EditorialReviewItem,
  Review,
  ReviewAggregate,
  ReviewAtAGlanceItem,
  ReviewAuthorVerification,
  ReviewAuthorVerificationMethod,
  ReviewCommunityScore,
  ReviewCriterion,
  ReviewDraft,
  ReviewEditorial,
  ReviewEditorialBreakdownItem,
  ReviewFaqItem,
  ReviewForm,
  ReviewFormCriterion,
  ReviewLinkItem,
  ReviewProsCons,
  ReviewReportPayload,
  ReviewReportRecord,
  ReviewRequest,
  ReviewRequestedBy,
  RequesterLeader,
  ReviewerLeader,
  ReviewSummary,
  ReviewTargetPost,
  ReviewViewerState,
  WPPost,
} from './types';

const NS = '/gistwheel/v1';
const APP_NS = '/mediamack/v1';

export interface ReviewDetail {
  review: Review;
  aggregate?: ReviewAggregate;
  targetPost?: ReviewTargetPost;
  editorial?: ReviewEditorial;
  atAGlance?: ReviewAtAGlanceItem[];
  faq?: ReviewFaqItem[];
  community?: ReviewCommunityScore;
  authorVerification?: ReviewAuthorVerification;
  requestedBy?: ReviewRequestedBy | null;
  viewerState?: ReviewViewerState;
  reviewForm?: ReviewForm;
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
        max: record.max === undefined ? undefined : asNumber(record.max, 5),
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
      max: record.max === undefined ? undefined : asNumber(record.max, 5),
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

function normalizeEditorialBreakdown(value: unknown): ReviewEditorialBreakdownItem[] | undefined {
  const items = asArray(value)
    .map((entry): ReviewEditorialBreakdownItem | null => {
      const record = asRecord(entry);
      const label = asString(record.label);
      if (!label) return null;
      return {
        label,
        value: asNumber(record.value ?? record.score),
        max: record.max === undefined ? undefined : asNumber(record.max, 5),
      };
    })
    .filter((entry): entry is ReviewEditorialBreakdownItem => entry !== null);
  return items.length > 0 ? items : undefined;
}

function normalizeProsCons(value: unknown): ReviewProsCons | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const pros = asArray(record.pros).map((entry) => plain(entry)).filter(Boolean);
  const cons = asArray(record.cons).map((entry) => plain(entry)).filter(Boolean);
  const labelsRecord = asRecord(record.labels);
  const prosLabel = asString(labelsRecord.pros);
  const consLabel = asString(labelsRecord.cons);
  if (pros.length === 0 && cons.length === 0 && !prosLabel && !consLabel) return undefined;
  return {
    pros,
    cons,
    labels: prosLabel || consLabel ? { pros: prosLabel || undefined, cons: consLabel || undefined } : undefined,
  };
}

function normalizeReviewLinks(value: unknown): ReviewLinkItem[] | undefined {
  const items = asArray(value)
    .map((entry): ReviewLinkItem | null => {
      const record = asRecord(entry);
      const url = asString(record.url);
      const text = asString(record.text);
      if (!url || !text) return null;
      return { text, url, nofollow: record.nofollow === undefined ? undefined : Boolean(record.nofollow) };
    })
    .filter((entry): entry is ReviewLinkItem => entry !== null);
  return items.length > 0 ? items : undefined;
}

function normalizeAtAGlance(value: unknown): ReviewAtAGlanceItem[] | undefined {
  const items = asArray(value)
    .map((entry): ReviewAtAGlanceItem | null => {
      const record = asRecord(entry);
      const label = asString(record.label ?? record.name);
      const rowValue = asString(record.value);
      if (!label || !rowValue) return null;
      return {
        name: asString(record.name) || undefined,
        label,
        type: asString(record.type) || undefined,
        value: rowValue,
        source: asString(record.source) || undefined,
        jsonld: record.jsonld === undefined ? undefined : Boolean(record.jsonld),
      };
    })
    .filter((entry): entry is ReviewAtAGlanceItem => entry !== null);
  return items.length > 0 ? items : undefined;
}

function normalizeFaq(value: unknown): ReviewFaqItem[] | undefined {
  const items = asArray(value)
    .map((entry) => {
      const record = asRecord(entry);
      const question = plain(record.question ?? record.q);
      const answer = asString(record.answer ?? record.a);
      if (!question || !answer) return null;
      return { question, answer };
    })
    .filter((entry): entry is ReviewFaqItem => Boolean(entry));
  return items.length > 0 ? items : undefined;
}

function normalizeCommunityScore(value: unknown): ReviewCommunityScore | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const score = record.score === undefined ? undefined : asNumber(record.score);
  const max = record.max === undefined ? undefined : asNumber(record.max, 5);
  const count = record.count === undefined ? undefined : asNumber(record.count);
  const votes = record.votes === undefined ? undefined : asNumber(record.votes);
  if (score === undefined && max === undefined && count === undefined && votes === undefined) return undefined;
  return { score, max, count, votes };
}

function normalizeVerificationMethods(value: unknown): ReviewAuthorVerificationMethod[] | undefined {
  const items = asArray(value)
    .map((entry): ReviewAuthorVerificationMethod | null => {
      const record = asRecord(entry);
      const label = asString(record.label ?? record.method ?? record.key);
      if (!label) return null;
      return {
        key: asString(record.key) || undefined,
        label,
        at: asString(record.at) || undefined,
        status: asString(record.status) || undefined,
      };
    })
    .filter((entry): entry is ReviewAuthorVerificationMethod => entry !== null);
  return items.length > 0 ? items : undefined;
}

function normalizeAuthorVerification(value: unknown): ReviewAuthorVerification | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const methods = normalizeVerificationMethods(record.methods);
  const provenance = normalizeVerificationMethods(record.provenance);
  const verified = record.verified === undefined ? undefined : Boolean(record.verified);
  if (verified === undefined && !methods && !provenance) return undefined;
  return { verified, methods, provenance };
}

function normalizeRequestedBy(value: unknown): ReviewRequestedBy | null | undefined {
  if (value === null) return null;
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const name = asString(record.name ?? record.title);
  const id = record.id === undefined ? undefined : (typeof record.id === 'number' ? record.id : asString(record.id));
  const hasAny = name || id !== undefined || asString(record.status) || asString(record.reviewUrl ?? record.review_url);
  if (!hasAny) return undefined;
  return {
    id,
    title: asString(record.title) || undefined,
    status: asString(record.status) || undefined,
    votes: record.votes === undefined ? undefined : asNumber(record.votes),
    createdAt: asString(record.createdAt ?? record.created_at) || undefined,
    updatedAt: asString(record.updatedAt ?? record.updated_at) || undefined,
    reviewUrl: asString(record.reviewUrl ?? record.review_url) || undefined,
    name: name || undefined,
    url: asString(record.url) || undefined,
    userId: record.userId === undefined && record.user_id === undefined ? undefined : asNumber(record.userId ?? record.user_id),
    guest: record.guest === undefined ? undefined : Boolean(record.guest),
  };
}

function normalizeViewerState(value: unknown): ReviewViewerState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const state: ReviewViewerState = {
    following: record.following === undefined ? undefined : Boolean(record.following),
    canFollow: record.canFollow === undefined ? undefined : Boolean(record.canFollow),
    canReport: record.canReport === undefined ? undefined : Boolean(record.canReport),
    hasReported: record.hasReported === undefined ? undefined : Boolean(record.hasReported),
    reports: record.reports === undefined ? undefined : asNumber(record.reports),
  };
  return Object.values(state).some((v) => v !== undefined) ? state : undefined;
}

/**
 * Review-form field flags are presence-based on the server: an empty string or
 * array means "available with no preset value". Only an explicit false-like
 * value disables a field.
 */
function fieldEnabled(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (value === false || value === 0 || value === '0' || value === 'false') return false;
  return true;
}

function normalizeReviewForm(value: unknown): ReviewForm | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const criteria = asArray(record.criteria)
    .map((entry) => {
      const item = asRecord(entry);
      const key = asString(item.key);
      const label = asString(item.label, key);
      if (!key || !label) return null;
      const max = item.max === undefined ? undefined : asNumber(item.max, 5);
      return { key, label, max } as ReviewFormCriterion;
    })
    .filter((entry): entry is ReviewFormCriterion => Boolean(entry));
  const fieldsRecord = asRecord(record.fields);
  const fields = Object.keys(fieldsRecord).length > 0
    ? {
        title: fieldEnabled(fieldsRecord.title),
        body: fieldEnabled(fieldsRecord.body),
        pros: fieldEnabled(fieldsRecord.pros),
        cons: fieldEnabled(fieldsRecord.cons),
        location: fieldEnabled(fieldsRecord.location),
        proofUrl: fieldEnabled(fieldsRecord.proofUrl),
        media: fieldEnabled(fieldsRecord.media),
        coords: fieldEnabled(fieldsRecord.coords),
      }
    : undefined;
  if (criteria.length === 0 && !fields) return undefined;
  return { criteria: criteria.length > 0 ? criteria : undefined, fields };
}

function normalizeEditorial(value: unknown): ReviewEditorial | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = asRecord(value);
  const breakdown = normalizeEditorialBreakdown(record.breakdown);
  const prosCons = normalizeProsCons(record.prosCons ?? record.pros_cons);
  const links = normalizeReviewLinks(record.links);
  const editorial: ReviewEditorial = {
    score: record.score === undefined ? undefined : asNumber(record.score),
    max: record.max === undefined ? undefined : asNumber(record.max, 5),
    type: asString(record.type) || undefined,
    ratingType: asString(record.ratingType ?? record.rating_type) || undefined,
    hasReview: record.hasReview === undefined && record.has_review === undefined ? undefined : Boolean(record.hasReview ?? record.has_review),
    summary: plain(record.summary) || undefined,
    verdict: plain(record.verdict) || undefined,
    breakdown,
    prosCons,
    links,
  };
  return Object.values(editorial).some((v) => v !== undefined) ? editorial : undefined;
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

  const editorial = normalizeEditorial(record.editorial);
  const atAGlance = normalizeAtAGlance(record.atAGlance ?? record.at_a_glance);
  const faq = normalizeFaq(record.faq);
  const community = normalizeCommunityScore(record.community ?? record.communityScore ?? record.community_score);
  const authorVerification = normalizeAuthorVerification(record.authorVerification ?? record.author_verification);
  const requestedBy = normalizeRequestedBy(record.requestedBy ?? record.requested_by);
  const viewerState = normalizeViewerState(record.viewerState ?? record.viewer_state);
  const reviewForm = normalizeReviewForm(record.reviewForm ?? record.review_form);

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
    proof_url: record.proof_url === undefined && record.proofUrl === undefined ? undefined : asString(record.proof_url ?? record.proofUrl),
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
    editorial,
    atAGlance,
    faq,
    community,
    authorVerification,
    requestedBy,
    viewerState,
    reviewForm,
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

  const editorialBreakdown = normalizeEditorialBreakdown(record.editorialBreakdown ?? record.editorial_breakdown);
  const atAGlance = normalizeAtAGlance(record.atAGlance ?? record.at_a_glance);
  const communityScore = normalizeCommunityScore(record.communityScore ?? record.community_score ?? record.community);
  const authorVerification = normalizeAuthorVerification(record.authorVerification ?? record.author_verification);
  const requestedBy = normalizeRequestedBy(record.requestedBy ?? record.requested_by);
  const viewerState = normalizeViewerState(record.viewerState ?? record.viewer_state);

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
    editorialScore: record.editorialScore === undefined && record.editorial_score === undefined ? undefined : asNumber(record.editorialScore ?? record.editorial_score),
    editorialMax: record.editorialMax === undefined && record.editorial_max === undefined ? undefined : asNumber(record.editorialMax ?? record.editorial_max, 5),
    editorialSummary: plain(record.editorialSummary ?? record.editorial_summary) || undefined,
    editorialBreakdown,
    atAGlance,
    communityScore,
    authorVerification,
    requestedBy,
    viewerState,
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
  schema?: string,
): Promise<AppReviewFeedPage> {
  const response = await request<{ items?: unknown[]; total?: number; totalPages?: number }>({
    path: `${APP_NS}/app/reviews`,
    query: { page, per_page: perPage, schema },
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

/** Community leader cards from the companion parity endpoint. */
export async function getCommunityLeaders(signal?: AbortSignal): Promise<CommunityLeaders> {
  try {
    const response = await requestData<{
      reviewers?: unknown[];
      requesters?: unknown[];
    }>({
      path: `${APP_NS}/app/community-leaders`,
      query: { limit: 5 },
      signal,
    });
    return {
      reviewers: asArray(response.reviewers)
        .map(normalizeReviewerLeader)
        .filter((leader): leader is ReviewerLeader => Boolean(leader)),
      requesters: asArray(response.requesters)
        .map(normalizeRequesterLeader)
        .filter((leader): leader is RequesterLeader => Boolean(leader)),
    };
  } catch {
    // Older companion versions do not expose this additive endpoint.
    return { reviewers: [], requesters: [] };
  }
}

function normalizeLeaderBase(value: unknown): CommunityLeader | undefined {
  const record = asRecord(value);
  const userId = asNumber(record.userId ?? record.user_id);
  if (userId <= 0) return undefined;
  return {
    userId,
    name: asString(record.name ?? record.display_name).trim() || 'Community member',
    url: asString(record.url ?? record.link),
    avatar: asString(record.avatar ?? record.avatar_url) || undefined,
  };
}

function normalizeReviewerLeader(value: unknown): ReviewerLeader | undefined {
  const base = normalizeLeaderBase(value);
  if (!base) return undefined;
  const record = asRecord(value);
  return {
    ...base,
    reviews: asNumber(record.reviews ?? record.review_count),
    average: asNumber(record.average ?? record.average_rating),
    helpful: asNumber(record.helpful ?? record.helpful_count),
    verified: Boolean(record.verified),
    badges: asArray(record.badges)
      .map((badge) => {
        const item = asRecord(badge);
        return {
          label: asString(item.label ?? item.name) || undefined,
          description: asString(item.description) || undefined,
          icon: asString(item.icon) || undefined,
        };
      })
      .filter((badge) => Boolean(badge.label || badge.description)),
  };
}

function normalizeRequesterLeader(value: unknown): RequesterLeader | undefined {
  const base = normalizeLeaderBase(value);
  if (!base) return undefined;
  const record = asRecord(value);
  return {
    ...base,
    requests: asNumber(record.requests ?? record.request_count),
    fulfilled: asNumber(record.fulfilled ?? record.fulfilled_count),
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
    editorial?: unknown;
    atAGlance?: unknown;
    at_a_glance?: unknown;
    faq?: unknown;
    community?: unknown;
    authorVerification?: unknown;
    author_verification?: unknown;
    requestedBy?: unknown;
    requested_by?: unknown;
    viewerState?: unknown;
    viewer_state?: unknown;
    reviewForm?: unknown;
    review_form?: unknown;
  }>({
    path: `${APP_NS}/app/reviews/${id}`,
    signal,
  });
  const review = normalizeCommunityReview(payload.review);
  if (!review) throw new Error('Review not found.');
  const targetPost = normalizeTargetPost(payload.targetPost ?? review.targetPost);
  const editorial = normalizeEditorial(payload.editorial) ?? review.editorial;
  const atAGlance = normalizeAtAGlance(payload.atAGlance ?? payload.at_a_glance) ?? review.atAGlance;
  const faq = normalizeFaq(payload.faq) ?? review.faq;
  const community = normalizeCommunityScore(payload.community) ?? review.community;
  const authorVerification = normalizeAuthorVerification(payload.authorVerification ?? payload.author_verification) ?? review.authorVerification;
  const requestedByRaw = payload.requestedBy ?? payload.requested_by;
  const requestedBy = requestedByRaw !== undefined ? normalizeRequestedBy(requestedByRaw) : review.requestedBy;
  const viewerState = normalizeViewerState(payload.viewerState ?? payload.viewer_state) ?? review.viewerState;
  const reviewForm = normalizeReviewForm(payload.reviewForm ?? payload.review_form) ?? review.reviewForm;

  const enrichedReview: Review = {
    ...review,
    targetPost: targetPost ?? review.targetPost,
    permalink: review.permalink || targetPost?.permalink || '',
    editorial,
    atAGlance,
    faq,
    community,
    authorVerification,
    requestedBy,
    viewerState,
    reviewForm,
  };

  return {
    review: enrichedReview,
    aggregate: payload.aggregate,
    targetPost,
    editorial,
    atAGlance,
    faq,
    community,
    authorVerification,
    requestedBy,
    viewerState,
    reviewForm,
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
      title: draft.title,
      body: draft.body,
      media_ids: draft.mediaIds ?? [],
      pros: draft.pros ?? [],
      cons: draft.cons ?? [],
      // Reviews Pro stores criteria as a keyed map, not a list.
      criteria: Object.fromEntries(
        (draft.criteria ?? []).map((item) => [item.key, { score: item.score }]),
      ),
      location: draft.location,
      proof_url: draft.proofUrl,
      latitude: draft.latitude,
      longitude: draft.longitude,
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

export interface RequestTransparency {
  open: number;
  fulfilled: number;
  approved: number;
  items: ReviewRequest[];
}

const ACTIVITY_TYPES = new Set<CommunityActivityItem['type']>([
  'review',
  'request',
  'registration',
  'comment',
]);

/**
 * Public homepage activity feed supplied by the companion plugin. It mirrors
 * the Mediamack site's Recent Community Activity panel and never includes
 * emails or private profile fields.
 */
export async function getCommunityActivity(
  limit = 7,
  signal?: AbortSignal,
): Promise<CommunityActivity> {
  let payload: unknown;
  try {
    payload = await requestData<unknown>({
      path: `${APP_NS}/app/community-activity`,
      query: { limit },
      signal,
    });
  } catch (error) {
    // Older companion plugins do not expose the activity route. Treat that as
    // "not available" instead of a network failure so Home can explain it.
    if (error instanceof ApiError && (error.status === 404 || error.code === 'rest_no_route')) {
      return { available: false, items: [] };
    }
    throw error;
  }
  const root = asRecord(payload);
  const rows = Array.isArray(root.items) ? root.items : [];
  const items = rows
    .map((row): CommunityActivityItem | null => {
      const item = asRecord(row);
      const actor = asRecord(item.actor);
      const type = String(item.type ?? '').toLowerCase();
      const name = plain(actor.name);
      const action = plain(item.action);
      if (!name || !action || !ACTIVITY_TYPES.has(type as CommunityActivityItem['type'])) {
        return null;
      }
      const timestamp = asNumber(item.timestamp, 0);
      return {
        id: String(item.id ?? `${type}-${timestamp}-${name}`),
        type: type as CommunityActivityItem['type'],
        actor: {
          id: asNumber(actor.id, 0),
          name,
          url: asString(actor.url),
        },
        action,
        title: plain(item.title),
        url: asString(item.url),
        cta: plain(item.cta),
        created_at: asString(item.created_at),
        timestamp,
      };
    })
    .filter((item): item is CommunityActivityItem => Boolean(item));

  return {
    available: root.available !== false,
    items,
  };
}

/** Public, sanitized request board supplied by the companion plugin. */
export async function getRequests(limit = 50, signal?: AbortSignal): Promise<ReviewRequest[]> {
  const payload = await requestData<unknown>({
    path: `${APP_NS}/app/request-transparency`,
    query: { limit },
    signal,
  });
  const root = asRecord(payload);
  const rows = Array.isArray(root.items) ? root.items : Array.isArray(payload) ? payload : [];
  return rows
    .map((row): ReviewRequest | null => {
      const item = asRecord(row);
      const id = asNumber(item.id, 0);
      const title = plain(item.title);
      if (!id || !title) return null;
      const requestedBy = asRecord(item.requestedBy ?? item.requested_by);
      return {
        ...item,
        id,
        title,
        schema: String(item.schema ?? item.schema_key ?? ''),
        status: asString(item.status, 'open'),
        votes: asNumber(item.votes ?? item.upvotes, 0),
        created_at: asString(item.created_at, asString(item.createdAt)),
        requestedBy: Object.keys(requestedBy).length > 0 ? requestedBy : undefined,
      } as ReviewRequest;
    })
    .filter((item): item is ReviewRequest => Boolean(item));
}

export interface ReviewRequestFieldOption {
  value: string;
  label: string;
}

export interface ReviewRequestField {
  /** Exact schema field name, including camelCase such as `byArtist`. */
  name: string;
  label: string;
  type: string;
  multiline: boolean;
  required: boolean;
  options: ReviewRequestFieldOption[];
}

export interface ReviewRequestFields {
  schema: string;
  fields: ReviewRequestField[];
  count: number;
}

function normalizeReviewRequestFields(payload: unknown, fallbackSchema: string): ReviewRequestFields | null {
  const root = asRecord(payload);
  const schema = asString(root.schema ?? root.schema_key, fallbackSchema);
  const rawFields = Array.isArray(root.fields) ? root.fields : [];
  const fields = rawFields
    .map((raw): ReviewRequestField | null => {
      const record = asRecord(raw);
      const name = asString(record.name ?? record.key);
      if (!name) return null;
      const options = (Array.isArray(record.options) ? record.options : [])
        .map((rawOption) => {
          const option = asRecord(rawOption);
          const value = asString(option.value ?? option.key);
          return { value, label: asString(option.label, value) };
        })
        .filter((option) => Boolean(option.value));
      return {
        name,
        label: asString(record.label, name),
        type: asString(record.type, 'text'),
        multiline: Boolean(record.multiline),
        required: Boolean(record.required),
        options,
      };
    })
    .filter((field): field is ReviewRequestField => Boolean(field));

  if (!fields.length) return null;
  return { schema, fields, count: fields.length };
}

/** Schema-specific request fields. Old companion servers return null. */
export async function getReviewRequestFields(
  schema: string,
  signal?: AbortSignal,
): Promise<ReviewRequestFields | null> {
  if (!schema) return null;
  try {
    const payload = await requestData<unknown>({
      path: `${APP_NS}/app/review-request-fields`,
      query: { schema },
      signal,
    });
    return normalizeReviewRequestFields(payload, schema);
  } catch {
    return null;
  }
}

export interface ReviewRequestDraft {
  schema: string;
  title: string;
  note?: string;
  referenceUrl?: string;
  fields?: Record<string, string>;
}

export async function createReviewRequest(draft: ReviewRequestDraft): Promise<{
  id: number;
  message: string;
  status: string;
}> {
  const fields = draft.fields && Object.keys(draft.fields).length ? draft.fields : undefined;
  const payload = await requestData<unknown>({
    path: `${APP_NS}/app/request-review`,
    method: 'POST',
    auth: true,
    body: {
      schema: draft.schema,
      title: draft.title,
      note: draft.note,
      reference_url: draft.referenceUrl,
      fields,
    },
  });
  const root = asRecord(payload);
  return {
    id: asNumber(root.id, 0),
    message: asString(root.message, 'Your request was submitted.'),
    status: asString(root.status, 'pending'),
  };
}

export async function getReviewForm(
  params: { targetPostId?: number; entityType?: string },
  signal?: AbortSignal,
): Promise<ReviewForm | null> {
  if (!params.targetPostId && !params.entityType) return null;
  try {
    const payload = await requestData<unknown>({
      path: `${APP_NS}/app/review-form`,
      auth: true,
      query: {
        target_post_id: params.targetPostId,
        entity_type: params.entityType,
      },
      signal,
    });
    return normalizeReviewForm(payload) ?? normalizeReviewForm(asRecord(payload).reviewForm ?? asRecord(payload).review_form) ?? null;
  } catch {
    return null;
  }
}

export async function getViewerState(
  params: { targetPostId?: number; reviewId?: number },
  signal?: AbortSignal,
): Promise<ReviewViewerState | null> {
  if (!params.targetPostId && !params.reviewId) return null;
  try {
    const payload = await requestData<unknown>({
      path: `${APP_NS}/app/viewer-state`,
      auth: true,
      query: {
        target_post_id: params.targetPostId,
        review_id: params.reviewId,
      },
      signal,
    });
    return normalizeViewerState(payload) ?? normalizeViewerState(asRecord(payload).viewerState ?? asRecord(payload).viewer_state) ?? null;
  } catch {
    return null;
  }
}

export async function followTarget(input: {
  targetType: 'item' | 'topic' | 'member';
  targetId: string | number;
  unfollow?: boolean;
}): Promise<{ following: boolean; message?: string }> {
  const payload = await requestData<{ following?: unknown; message?: unknown }>({
    path: `${APP_NS}/app/follow`,
    method: 'POST',
    auth: true,
    body: {
      targetType: input.targetType,
      targetId: input.targetId,
      unfollow: input.unfollow,
    },
  });
  return {
    following: Boolean(payload?.following),
    message: asString(payload?.message) || undefined,
  };
}

export async function submitReport(payload: ReviewReportPayload): Promise<unknown> {
  return requestData<unknown>({
    path: `${APP_NS}/app/reports`,
    method: 'POST',
    auth: true,
    body: {
      targetType: payload.targetType,
      targetId: payload.targetId,
      reason: payload.reason,
      detail: payload.detail,
    },
  });
}

export async function getReports(signal?: AbortSignal): Promise<ReviewReportRecord[]> {
  const payload = await requestData<unknown>({
    path: `${APP_NS}/app/reports`,
    auth: true,
    signal,
  });
  const items = Array.isArray(payload)
    ? payload
    : asArray(asRecord(payload).items ?? asRecord(payload).reports);
  return items.map((entry) => {
    const record = asRecord(entry);
    return {
      ...(record as ReviewReportRecord),
      id: record.id === undefined ? undefined : (typeof record.id === 'number' ? record.id : asString(record.id)),
      targetType: asString(record.targetType ?? record.target_type) || undefined,
      targetId: record.targetId === undefined && record.target_id === undefined ? undefined : asNumber(record.targetId ?? record.target_id),
      reason: asString(record.reason) || undefined,
      detail: asString(record.detail) || undefined,
      status: asString(record.status) || undefined,
      createdAt: asString(record.createdAt ?? record.created_at) || undefined,
    };
  });
}
