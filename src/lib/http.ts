import { API_ROOT } from '@/config';
import {
  clearTokens,
  getAccessToken,
  getAuthMode,
  getBasicAuthorizationHeader,
  getRefreshToken,
  saveTokens,
} from './token';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  /** Path relative to /wp-json, e.g. `/wp/v2/posts`. */
  path: string;
  method?: Method;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** Attach plugin bearer tokens or Basic app-password credentials; refresh bearer tokens on 401. */
  auth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiResponse<T> {
  data: T;
  headers: Headers;
  status: number;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_ROOT}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;

  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === 'string') return record.message;
  }
  return fallback;
}

function errorCode(payload: unknown): string | undefined {
  if (payload && typeof payload === 'object') {
    const code = (payload as Record<string, unknown>).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

async function refreshAccessToken(): Promise<boolean> {
  if ((await getAuthMode()) === 'basic') return false;
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  try {
    const response = await fetch(buildUrl('/mediamack/v1/auth/refresh'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) {
      await clearTokens();
      return false;
    }
    const payload = (await parseBody(response)) as {
      accessToken?: string;
      refreshToken?: string;
    };
    if (!payload?.accessToken || !payload?.refreshToken) return false;
    await saveTokens(payload.accessToken, payload.refreshToken);
    return true;
  } catch {
    return false;
  }
}

/** Performs a single HTTP request without refresh/retry logic. */
async function fetchOnce<T>(options: RequestOptions, authHeader?: string | null): Promise<ApiResponse<T>> {
  const { path, method = 'GET', query, body, signal, timeoutMs = 20000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  const headers: Record<string, string> = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (authHeader) headers.Authorization = authHeader;

  try {
    const response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await parseBody(response);
    if (!response.ok) {
      throw new ApiError(
        errorMessage(payload, `Request failed with status ${response.status}`),
        response.status,
        errorCode(payload),
        payload,
      );
    }
    return { data: payload as T, headers: response.headers, status: response.status };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Public API request. Attaches auth when requested and refreshes expired bearer tokens once. */
export async function request<T>(options: RequestOptions): Promise<ApiResponse<T>> {
  const mode = options.auth ? await getAuthMode() : null;
  const accessToken = options.auth && mode === 'token' ? await getAccessToken() : null;
  const authHeader = !options.auth
    ? null
    : mode === 'basic'
      ? await getBasicAuthorizationHeader()
      : accessToken
        ? `Bearer ${accessToken}`
        : null;

  try {
    return await fetchOnce<T>(options, authHeader);
  } catch (error) {
    const isUnauthorized = error instanceof ApiError && error.status === 401;
    if (!isUnauthorized || !options.auth) throw error;

    if (mode === 'basic') {
      // Application passwords cannot be refreshed from the app; require sign-in again.
      await clearTokens();
      throw error;
    }

    if (!(await refreshAccessToken())) throw error;
    const refreshed = await getAccessToken();
    return fetchOnce<T>(options, refreshed ? `Bearer ${refreshed}` : null);
  }
}

/** Convenience wrapper that returns only the parsed body. */
export async function requestData<T>(options: RequestOptions): Promise<T> {
  return (await request<T>(options)).data;
}

/** Reads pagination headers returned by WordPress list endpoints. */
export function pagination(headers: Headers): { total: number; totalPages: number } {
  return {
    total: Number(headers.get('X-WP-Total') ?? 0),
    totalPages: Number(headers.get('X-WP-TotalPages') ?? 0),
  };
}
