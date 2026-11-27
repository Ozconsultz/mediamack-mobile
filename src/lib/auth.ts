import { clearTokens, getAccessToken, saveTokens } from './token';
import { requestData } from './http';
import type { AppUser, AuthSession } from './types';

const NS = '/mediamack/v1/auth';

export async function login(identifier: string, password: string): Promise<AuthSession> {
  const session = await requestData<AuthSession>({
    path: `${NS}/login`,
    method: 'POST',
    body: { identifier, password },
  });
  await saveTokens(session.accessToken, session.refreshToken);
  return session;
}

export async function register(input: {
  username: string;
  email: string;
  password: string;
}): Promise<AuthSession> {
  const session = await requestData<AuthSession>({
    path: `${NS}/register`,
    method: 'POST',
    body: input,
  });
  await saveTokens(session.accessToken, session.refreshToken);
  return session;
}

export async function fetchCurrentUser(): Promise<AppUser> {
  return requestData<AppUser>({ path: `${NS}/me`, auth: true });
}

export async function restoreSession(): Promise<AppUser | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    return await fetchCurrentUser();
  } catch {
    await clearTokens();
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await requestData({ path: `${NS}/logout`, method: 'POST', auth: true });
  } catch {
    // Logging out locally must always succeed, even when offline.
  }
  await clearTokens();
}
