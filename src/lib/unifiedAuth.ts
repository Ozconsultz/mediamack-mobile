import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { SITE_URL } from '@/config';
import { openExternalUrl } from './browser';
import { requestData } from './http';
import { saveBridgeOnlySession, saveTokens, type AuthMode } from './token';
import type { AppUser } from './types';

WebBrowser.maybeCompleteAuthSession();

export type UnifiedAuthProvider = 'email' | 'passkey' | 'google' | 'linkedin' | 'telegram';
export type OAuthProvider = 'google' | 'linkedin';

const AUTH_STATE_PREFIX = 'mmapp_';
/** An unfinished browser session is only trusted for a limited time. */
const AUTH_STATE_TTL_MS = 10 * 60 * 1000;
let expectedAuthState: { value: string; expiresAt: number } | null = null;

/**
 * Completion URL watched by the browser session. The provider itself is sent
 * to the website's already-registered web callback by the server, so this
 * custom scheme is never registered with Google or LinkedIn.
 */
export const OAUTH_REDIRECT_URI = makeRedirectUri({ scheme: 'mediamack', path: 'auth' });

export function isProviderConfigured(provider: UnifiedAuthProvider): boolean {
  if (provider === 'email') return true;
  // OAuth availability is decided by the server config, not by build-time env.
  if (provider === 'google' || provider === 'linkedin') return true;
  if (provider === 'passkey') return Boolean(process.env.EXPO_PUBLIC_PASSKEY_URL);
  return Boolean(process.env.EXPO_PUBLIC_TELEGRAM_AUTH_URL);
}

/**
 * Asks the site to create a one-time OAuth request using its registered
 * callback URL. The returned URL must be opened in the platform browser.
 */
export async function startSocialAuth(provider: OAuthProvider): Promise<string> {
  const generatedState = generateAuthState();
  const result = await requestData<{ authorizationUrl?: string; state?: string }>({
    path: '/mediamack/v1/auth/social-start',
    method: 'POST',
    body: { provider, state: generatedState },
  });
  if (!result.authorizationUrl) {
    throw new Error('The site did not return a sign-in URL. Please try again.');
  }

  // Prefer the state the server actually put in the authorization request.
  // Older endpoints may omit it entirely, in which case ours is authoritative.
  const echoedState = result.state || stateFromUrl(result.authorizationUrl) || generatedState;
  expectedAuthState = { value: echoedState, expiresAt: Date.now() + AUTH_STATE_TTL_MS };
  return result.authorizationUrl;
}

function stateFromUrl(url: string): string | undefined {
  try {
    return new URL(url).searchParams.get('state') || undefined;
  } catch {
    return undefined;
  }
}

/** Generates a cryptographically random state for a social sign-in attempt. */
export function generateAuthState(): string {
  return `${AUTH_STATE_PREFIX}${Crypto.randomUUID()}`;
}

export function clearAuthState(): void {
  expectedAuthState = null;
}

/**
 * Callbacks without state are accepted for compatibility with the current
 * plugin. A callback that carries state must match the value remembered for
 * the active browser session.
 */
export function isAuthCallbackStateValid(result: AuthCallbackResult): boolean {
  if (!result.state) return true;
  const expected = expectedAuthState;
  if (!expected) return true;
  if (Date.now() > expected.expiresAt) {
    expectedAuthState = null;
    return true;
  }
  if (expected.value !== result.state) return false;
  expectedAuthState = null;
  return true;
}

/** Opens a server-managed passkey or Telegram handoff in the platform browser. */
export async function startProviderHandoff(
  provider: 'passkey' | 'telegram',
  urlOverride?: string,
): Promise<boolean> {
  const value =
    urlOverride ??
    (provider === 'passkey'
      ? process.env.EXPO_PUBLIC_PASSKEY_URL
      : process.env.EXPO_PUBLIC_TELEGRAM_AUTH_URL);
  return value ? openExternalUrl(value) : false;
}

/**
 * Exchanges an OAuth authorization code, passkey assertion or Telegram auth
 * payload for a signed-in user. The WordPress-side signer verifies the
 * provider credential, calls the private bridge SSO exchange and returns a
 * bridge bearer token. No provider secrets are stored in the app.
 */
export async function exchangeUnifiedAuth(
  provider: UnifiedAuthProvider,
  credential?: string | Record<string, unknown>,
): Promise<{ user: AppUser; mode: AuthMode }> {
  if (provider === 'email') throw new Error('Use email and password sign-in instead.');
  if (!credential) throw new Error(`${labelFor(provider)} sign-in was not completed.`);

  const session = await requestData<{
    accessToken?: string;
    token?: string;
    refreshToken?: string;
    mode?: 'token' | 'bridge';
    user: Record<string, unknown>;
  }>({
    path: '/mediamack/v1/auth/social-exchange',
    method: 'POST',
    body: {
      provider,
      credential,
      redirectUri: OAUTH_REDIRECT_URI,
      siteUrl: SITE_URL,
    },
  });

  const token = session.accessToken ?? session.token;
  if (!token) throw new Error('The sign-in response did not include a token.');

  const user = normalizeUser(session.user);
  // Only an explicit bridge response is a bridge-only session; every other
  // response is a plugin token session.
  const mode: AuthMode = session.mode === 'bridge' ? 'bridge' : 'token';
  if (mode === 'token') {
    await saveTokens(token, session.refreshToken ?? '');
  } else {
    await saveBridgeOnlySession(token);
  }
  return { user, mode };
}

function normalizeUser(value: Record<string, unknown>): AppUser {
  const username = String(value.username ?? value.user_login ?? '');
  return {
    id: Number(value.id ?? 0),
    username,
    email: String(value.email ?? value.user_email ?? ''),
    displayName: String(value.displayName ?? value.display_name ?? username),
    avatar:
      typeof value.avatar === 'string' && value.avatar
        ? value.avatar
        : typeof value.avatarUrl === 'string' && value.avatarUrl
          ? value.avatarUrl
          : undefined,
    roles: Array.isArray(value.roles) ? value.roles.map(String) : undefined,
  };
}

export interface AuthCallbackResult {
  token?: string;
  refreshToken?: string;
  user?: AppUser;
  /** Only an explicit `mode=token` or `mode=bridge` maps to a mode. */
  mode?: 'token' | 'bridge';
  state?: string;
  error?: string;
  message?: string;
}

/**
 * Parses `mediamack://auth?...` and `mediamack:/auth?...` redirects from
 * server-managed sign-ins. The callback can return a plugin token session, a
 * legacy bridge token session, an app state value, or safe error details.
 */
export function parseAuthCallbackUrl(url: string): AuthCallbackResult | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'mediamack:') return null;
    const authorityForm =
      parsed.host === 'auth' && (parsed.pathname === '' || parsed.pathname === '/');
    const pathForm = parsed.host === '' && parsed.pathname === '/auth';
    if (!authorityForm && !pathForm) return null;

    const params = parsed.searchParams;
    const requestedMode = params.get('mode');
    const mode = requestedMode === 'token' || requestedMode === 'bridge' ? requestedMode : undefined;
    const state = params.get('state') ?? undefined;

    const error = params.get('error');
    if (error) {
      const message = params.get('message') ?? undefined;
      return { error, ...(message ? { message } : {}), ...(mode ? { mode } : {}), ...(state ? { state } : {}) };
    }

    const token = params.get('token') ?? '';
    const id = Number(params.get('id'));
    if (!token || !Number.isFinite(id) || id <= 0) return null;

    return {
      token,
      refreshToken: params.get('refreshToken') ?? '',
      user: normalizeUser({
        id,
        username: params.get('username') ?? '',
        email: params.get('email') ?? '',
        displayName: params.get('displayName') ?? '',
        avatarUrl: params.get('avatarUrl') ?? '',
      }),
      ...(mode ? { mode } : {}),
      ...(state ? { state } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Requests a server-generated one-time code. The server owns rate limiting and
 * expiry; no secret or code is stored in the app.
 */
export async function requestEmailOtp(email: string): Promise<{ message?: string; expiresIn?: number }> {
  return requestData<{ message?: string; expiresIn?: number }>({
    path: '/mediamack/v1/auth/otp/request',
    method: 'POST',
    body: { email: email.trim() },
  });
}

/** Verifies an email code and saves the returned plugin session. */
export async function verifyEmailOtp(email: string, code: string): Promise<{ user: AppUser; mode: AuthMode }> {
  const session = await requestData<{
    accessToken: string;
    refreshToken: string;
    user: Record<string, unknown>;
  }>({
    path: '/mediamack/v1/auth/otp/verify',
    method: 'POST',
    body: { email: email.trim(), code: code.trim() },
  });

  if (!session.accessToken) throw new Error('The sign-in response did not include a token.');
  await saveTokens(session.accessToken, session.refreshToken ?? '');
  return { user: normalizeUser(session.user), mode: 'token' };
}

export function labelFor(provider: UnifiedAuthProvider): string {
  switch (provider) {
    case 'email':
      return 'Email';
    case 'passkey':
      return 'Passkey';
    case 'google':
      return 'Google';
    case 'linkedin':
      return 'LinkedIn';
    case 'telegram':
      return 'Telegram';
  }
}
