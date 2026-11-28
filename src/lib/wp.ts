import { request, requestData, pagination } from './http';
import type { AppConfig, WPComment, WPMedia, WPPost, WPTerm } from './types';

export interface PostQuery {
  page?: number;
  perPage?: number;
  category?: number;
  search?: string;
  author?: number;
  orderBy?: 'date' | 'relevance' | 'modified' | 'title';
}

export async function getPosts(query: PostQuery = {}, signal?: AbortSignal) {
  const response = await request<WPPost[]>({
    path: '/wp/v2/posts',
    query: {
      _embed: 1,
      page: query.page ?? 1,
      per_page: query.perPage ?? 12,
      categories: query.category,
      search: query.search,
      author: query.author,
      orderby: query.orderBy ?? 'date',
      order: 'desc',
    },
    signal,
  });
  return { posts: response.data, page: query.page ?? 1, ...pagination(response.headers) };
}

export async function getPostBySlug(slug: string, signal?: AbortSignal): Promise<WPPost | null> {
  const posts = await requestData<WPPost[]>({
    path: '/wp/v2/posts',
    query: { slug, _embed: 1 },
    signal,
  });
  return posts[0] ?? null;
}

export async function getPostById(id: number, signal?: AbortSignal): Promise<WPPost | null> {
  try {
    return await requestData<WPPost>({
      path: `/wp/v2/posts/${id}`,
      query: { _embed: 1 },
      signal,
    });
  } catch {
    return null;
  }
}

export async function getPostsByIds(ids: number[]): Promise<WPPost[]> {
  if (ids.length === 0) return [];
  return requestData<WPPost[]>({
    path: '/wp/v2/posts',
    query: { include: ids.join(','), per_page: Math.min(ids.length, 100), _embed: 1 },
  });
}

export async function getCategories(): Promise<WPTerm[]> {
  return requestData<WPTerm[]>({
    path: '/wp/v2/categories',
    query: { per_page: 100, hide_empty: true, orderby: 'count', order: 'desc' },
  });
}

export async function getUsers(ids: number[]): Promise<Array<{ id: number; name: string; avatar_urls?: Record<string, string> }>> {
  if (ids.length === 0) return [];
  try {
    return await requestData({
      path: '/wp/v2/users',
      query: { include: ids.join(','), per_page: Math.min(ids.length, 100) },
    });
  } catch {
    return [];
  }
}

export async function getMedia(ids: number[]): Promise<WPMedia[]> {
  if (ids.length === 0) return [];
  try {
    return await requestData<WPMedia[]>({
      path: '/wp/v2/media',
      query: { include: ids.join(','), per_page: Math.min(ids.length, 100) },
    });
  } catch {
    return [];
  }
}

export async function getComments(postId: number, signal?: AbortSignal): Promise<WPComment[]> {
  if (!postId) return [];
  try {
    return await requestData<WPComment[]>({
      path: '/wp/v2/comments',
      query: { post: postId, per_page: 20, orderby: 'date', order: 'desc' },
      signal,
    });
  } catch {
    return [];
  }
}

export async function createComment(postId: number, content: string): Promise<WPComment> {
  return requestData<WPComment>({
    path: '/wp/v2/comments',
    method: 'POST',
    auth: true,
    body: { post: postId, content },
  });
}

export async function getAppConfig(): Promise<AppConfig | null> {
  try {
    return await requestData<AppConfig>({ path: '/mediamack/v1/config' });
  } catch {
    return null;
  }
}
