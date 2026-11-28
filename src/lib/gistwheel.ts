import { pagination, request, requestData } from './http';
import type {
  Review,
  ReviewAggregate,
  ReviewDraft,
  ReviewRequest,
  ReviewSummary,
} from './types';

const NS = '/gistwheel/v1';
const APP_NS = '/mediamack/v1';

export interface ReviewDetail {
  review: Review;
  aggregate?: ReviewAggregate;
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
  return { reviews: response.data, page: query.page ?? 1, ...pagination(response.headers) };
}

/** Full review detail from the companion plugin adapter. */
export async function getReviewDetail(id: number, signal?: AbortSignal): Promise<ReviewDetail> {
  return requestData<ReviewDetail>({
    path: `${APP_NS}/app/reviews/${id}`,
    signal,
  });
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
