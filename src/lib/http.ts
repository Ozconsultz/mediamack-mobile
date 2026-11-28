import { API_ROOT } from '@/config';
import {
  clearTokens,
  getAccessToken,
  getAuthMode,
  getBridgeToken,
  getBasicAuthorizationHeader,
  getRefreshToken,
  saveBridgeSessionToken,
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
  /** Path relative to the API root, e.g. `/wp/v2/posts`. */
  path: string;
  method?: Method;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  /** Attach credentials; refresh plugin bearer tokens on 401. */
  auth?: boolean;
  /** Override the API root, for example for the Gistwheel site. */
  baseUrl?: string;
  /** Force a bridge token header instead of sending the Mediamack plugin token. */
  authStrategy?: 'auto' | 'plugin' | 'bridge';
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiResponse<T> {
  data: T;
  headers: Headers;
  status: number;
}

function buildUrl(
  path: string,
  query?: RequestOptions['query'],
  baseUrl: string = API_ROOT,
): string {
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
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
  const mode = await getAuthMode();
  if (mode === 'basic' || mode === 'bridge') return false;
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

/**
 * Requests a fresh Gistwheel SSO token using the current Mediamack session.
 * Bridge tokens are short-lived, so a 401 should not require an app restart.
 */
async function refreshBridgeToken(): Promise<boolean> {
  if ((await getAuthMode()) !== 'token') return false;

  const call = (token: string) =>
    fetch(buildUrl('/mediamack/v1/auth/bridge-token'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: '{}',
    });

  let access = await getAccessToken();
  if (!access) return false;

  let response = await call(access);
  if (response.status === 401 && (await refreshAccessToken())) {
    access = await getAccessToken();
    if (!access) return false;
    response = await call(access);
  }
  if (!response.ok) return false;

  const payload = (await parseBody(response)) as { token?: string };
  if (!payload?.token) return false;
  await saveBridgeSessionToken(payload.token);
  return true;
}

/** Performs a single HTTP request without refresh/retry logic. */
async function fetchOnce<T>(
  options: RequestOptions,
  authHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
  const { path, method = 'GET', query, body, baseUrl, signal, timeoutMs = 20000 } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  const headers: Record<string, string> = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (authHeaders) Object.assign(headers, authHeaders);

  try {
    const response = await fetch(buildUrl(path, query, baseUrl), {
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
  // Gistwheel bridge routes live on gistwheel.com and accept only bridge
  // tokens. Never send a Mediamack plugin token to another site.
  if (options.auth && options.authStrategy === 'bridge') {
    const bridgeToken = await getBridgeToken();
    const headers = bridgeToken ? { 'X-Gistwheel-Bridge-Token': bridgeToken } : undefined;
    try {
      return await fetchOnce<T>(options, headers);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      if (!(await refreshBridgeToken())) throw error;
      const refreshed = await getBridgeToken();
      return fetchOnce<T>(
        options,
        refreshed ? { 'X-Gistwheel-Bridge-Token': refreshed } : undefined,
      );
    }
  }

  const mode = options.auth ? await getAuthMode() : null;
  let authHeaders: Record<string, string> | undefined;

  if (options.auth && mode === 'basic') {
    const basic = await getBasicAuthorizationHeader();
    if (basic) authHeaders = { Authorization: basic };
  } else if (options.auth && (mode === 'token' || mode === 'bridge')) {
    const token = await getAccessToken();
    if (token) {
      authHeaders =
        mode === 'bridge'
          ? { 'X-Gistwheel-Bridge-Token': token }
          : { Authorization: `Bearer ${token}` };
    }
  }

  // A plugin session can also carry a bridge token. Sending both headers lets
  // one signed-in user review Mediamack posts and read Gistwheel messages
  // without signing in twice.
  if (options.auth && mode !== 'bridge') {
    const bridgeToken = await getBridgeToken();
    if (bridgeToken) {
      authHeaders = { ...(authHeaders ?? {}), 'X-Gistwheel-Bridge-Token': bridgeToken };
    }
  }

  try {
    return await fetchOnce<T>(options, authHeaders);
  } catch (error) {
    const isUnauthorized = error instanceof ApiError && error.status === 401;
    if (!isUnauthorized || !options.auth) throw error;

    if (mode === 'basic' || mode === 'bridge') {
      // Neither application passwords nor bridge tokens can be refreshed here.
      await clearTokens();
      throw error;
    }

    if (!(await refreshAccessToken())) throw error;
    const refreshed = await getAccessToken();
    return fetchOnce<T>(options, refreshed ? { Authorization: `Bearer ${refreshed}` } : undefined);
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
