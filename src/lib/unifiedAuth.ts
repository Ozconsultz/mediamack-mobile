import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { SITE_URL } from '@/config';
import { openExternalUrl } from './browser';
import { requestData } from './http';
import { saveBridgeToken, saveTokens, type AuthMode } from './token';
import type { AppUser } from './types';

WebBrowser.maybeCompleteAuthSession();

export type UnifiedAuthProvider = 'email' | 'passkey' | 'google' | 'linkedin' | 'telegram';
export type OAuthProvider = 'google' | 'linkedin';

export const OAUTH_DISCOVERY: Record<
  OAuthProvider,
  { authorizationEndpoint: string; tokenEndpoint: string }
> = {
  google: {
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
  },
  linkedin: {
    authorizationEndpoint: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenEndpoint: 'https://www.linkedin.com/oauth/v2/accessToken',
  },
};

export const OAUTH_SCOPES: Record<OAuthProvider, string[]> = {
  google: ['openid', 'email', 'profile'],
  linkedin: ['openid', 'profile', 'email'],
};

export const OAUTH_CLIENT_IDS: Record<OAuthProvider, string> = {
  google: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '',
  linkedin: process.env.EXPO_PUBLIC_LINKEDIN_CLIENT_ID ?? '',
};

export const OAUTH_REDIRECT_URI = makeRedirectUri({ scheme: 'mediamack', path: 'auth' });

export function isProviderConfigured(provider: UnifiedAuthProvider): boolean {
  if (provider === 'email') return true;
  if (provider === 'google' || provider === 'linkedin') return Boolean(OAUTH_CLIENT_IDS[provider]);
  if (provider === 'passkey') return Boolean(process.env.EXPO_PUBLIC_PASSKEY_URL);
  return Boolean(process.env.EXPO_PUBLIC_TELEGRAM_AUTH_URL);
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
  const mode: AuthMode = session.mode === 'token' ? 'token' : 'bridge';
  if (mode === 'token') {
    await saveTokens(token, session.refreshToken ?? '');
  } else {
    await saveBridgeToken(token);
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

/**
 * Parses `mediamack://auth?token=...&id=...&username=...` redirects used by
 * server-managed passkey and Telegram handoffs.
 */
export function parseAuthCallbackUrl(url: string): { token: string; user: AppUser } | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'mediamack:') return null;
    if (parsed.host !== 'auth' && parsed.pathname !== '/auth') return null;

    const token = parsed.searchParams.get('token');
    const id = Number(parsed.searchParams.get('id'));
    if (!token || !Number.isFinite(id) || id <= 0) return null;

    return {
      token,
      user: normalizeUser({
        id,
        username: parsed.searchParams.get('username') ?? '',
        email: parsed.searchParams.get('email') ?? '',
        displayName: parsed.searchParams.get('displayName') ?? '',
        avatarUrl: parsed.searchParams.get('avatarUrl') ?? '',
      }),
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
