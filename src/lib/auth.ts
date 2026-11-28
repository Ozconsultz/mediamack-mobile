import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';
import {
  clearTokens,
  getAccessToken,
  getAuthMode,
  getBasicCredentials,
  getBridgeToken,
  saveBasicCredentials,
  saveBridgeSessionToken,
  saveTokens,
  type AuthMode,
} from './token';
import type { AppUser } from './types';

const NS = '/mediamack/v1/auth';
const BRIDGE_NS = '/gistwheel-bridge/v1';

interface WpMe {
  id: number;
  name?: string;
  username?: string;
  user_login?: string;
  email?: string;
  user_email?: string;
  avatar_urls?: Record<string, string>;
  roles?: string[];
  capabilities?: Record<string, boolean>;
}

export interface RestoredSession {
  user: AppUser;
  mode: AuthMode;
}

/** Plugin sign-in: exchanges username/password for rotating bearer tokens. */
export async function login(identifier: string, password: string): Promise<AppUser> {
  const session = await requestData<{ accessToken: string; refreshToken: string; user: AppUser }>({
    path: `${NS}/login`,
    method: 'POST',
    body: { identifier, password },
  });
  await saveTokens(session.accessToken, session.refreshToken);
  return session.user;
}

/** Plugin-free sign-in: stores a WordPress Application Password and authenticates with Basic Auth. */
export async function loginWithAppPassword(username: string, appPassword: string): Promise<AppUser> {
  await saveBasicCredentials(username, appPassword);
  try {
    return await fetchWpMe();
  } catch (error) {
    await clearTokens();
    throw error;
  }
}

/** In-app registration only exists when the companion plugin is active. */
export async function register(input: {
  username: string;
  email: string;
  password: string;
}): Promise<AppUser> {
  const session = await requestData<{ accessToken: string; refreshToken: string; user: AppUser }>({
    path: `${NS}/register`,
    method: 'POST',
    body: input,
  });
  await saveTokens(session.accessToken, session.refreshToken);
  return session.user;
}

/**
 * Upgrades the current plugin session with a bridge token for community
 * features. Failures are non-fatal: reviews and reading still work.
 */
export async function upgradeBridgeSession(): Promise<boolean> {
  if ((await getAuthMode()) !== 'token' || !(await getAccessToken())) return false;
  try {
    // Explicitly use the plugin token; a bridge token cannot mint itself.
    const session = await requestData<{ token?: string }>({
      path: '/mediamack/v1/auth/bridge-token',
      method: 'POST',
      auth: true,
      authStrategy: 'plugin',
    });
    if (!session.token) return false;
    // Keep it separate from the bearer/refresh tokens. A failure here is
    // non-fatal and must not clear the working plugin session.
    await saveBridgeSessionToken(session.token);
    return true;
  } catch {
    return false;
  }
}

/** Reads the user behind a Gistwheel bridge SSO token. */
export async function fetchBridgeUser(): Promise<AppUser> {
  const me = await requestData<{
    id: number;
    email?: string;
    displayName?: string;
    username?: string;
    roles?: string[];
    avatarUrl?: string;
  }>({
    path: `${BRIDGE_NS}/me`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    auth: true,
  });
  const username = me.username ?? '';

  return {
    id: Number(me.id),
    username,
    email: me.email ?? '',
    displayName: me.displayName ?? username,
    avatar: me.avatarUrl,
    roles: me.roles,
  };
}

export async function fetchCurrentUser(): Promise<AppUser> {
  const mode = await getAuthMode();
  if (mode === 'basic') return fetchWpMe();
  // Bridge-only sessions read from the bridge API with its own token.
  if (mode === 'bridge') return fetchBridgeUser();
  return requestData<AppUser>({ path: `${NS}/me`, auth: true, authStrategy: 'plugin' });
}

/** Reads the signed-in WordPress user through core REST, used for app-password sessions. */
export async function fetchWpMe(): Promise<AppUser> {
  const me = await requestData<WpMe>({
    path: '/wp/v2/users/me',
    query: { context: 'edit' },
    auth: true,
  });
  const username = me.username ?? me.user_login ?? '';
  const avatar = me.avatar_urls?.['96'] ?? me.avatar_urls?.['48'] ?? Object.values(me.avatar_urls ?? {})[0];

  return {
    id: me.id,
    username,
    email: me.email ?? me.user_email ?? '',
    displayName: me.name ?? username,
    avatar,
    roles: me.roles,
    capabilities: me.capabilities,
  };
}

export async function restoreSession(): Promise<RestoredSession | null> {
  const mode = await getAuthMode();
  const hasCredentials =
    mode === 'basic'
      ? Boolean(await getBasicCredentials())
      : mode === 'bridge'
        ? Boolean(await getBridgeToken())
        : Boolean(await getAccessToken());
  if (!hasCredentials) return null;

  try {
    return { user: await fetchCurrentUser(), mode };
  } catch {
    await clearTokens();
    return null;
  }
}

/** Revokes plugin tokens when possible; app passwords and bridge tokens are cleared locally. */
export async function logout(mode?: AuthMode): Promise<void> {
  const active = mode ?? (await getAuthMode());
  if (active === 'token') {
    try {
      await requestData({ path: `${NS}/logout`, method: 'POST', auth: true });
    } catch {
      // Logging out locally must always succeed, even when offline.
    }
  }
  await clearTokens();
}
