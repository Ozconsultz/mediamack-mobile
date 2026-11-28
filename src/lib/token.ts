import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'mediamack.accessToken';
const REFRESH_TOKEN_KEY = 'mediamack.refreshToken';
const BRIDGE_TOKEN_KEY = 'mediamack.bridgeToken';
const BASIC_USER_KEY = 'mediamack.basicUser';
const BASIC_PASSWORD_KEY = 'mediamack.basicPassword';
const AUTH_MODE_KEY = 'mediamack.authMode';

export type AuthMode = 'token' | 'basic' | 'bridge';

/** Access tokens live in the secure keystore (Keychain / Keystore), never AsyncStorage. */
export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
    SecureStore.setItemAsync(AUTH_MODE_KEY, 'token'),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  return read(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return read(REFRESH_TOKEN_KEY);
}

/**
 * Stores a Gistwheel bridge SSO token. Bridge tokens are sent with the
 * bridge-specific header and cannot be refreshed from the app, so no refresh
 * token is written.
 */
export async function saveBridgeToken(token: string): Promise<void> {
  await saveBridgeOnlySession(token);
}

/** Legacy bridge-only sign-in: no plugin tokens are kept in this mode. */
export async function saveBridgeOnlySession(token: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, ''),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, ''),
    SecureStore.setItemAsync(BRIDGE_TOKEN_KEY, token),
    SecureStore.setItemAsync(AUTH_MODE_KEY, 'bridge'),
  ]);
}

/**
 * Stores a bridge token alongside a plugin session. This only writes the
 * bridge key so the bearer token and auth mode remain untouched.
 */
export async function saveBridgeSessionToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(BRIDGE_TOKEN_KEY, token);
}

export async function getBridgeToken(): Promise<string | null> {
  return read(BRIDGE_TOKEN_KEY);
}

export async function clearBridgeToken(): Promise<void> {
  await SecureStore.deleteItemAsync(BRIDGE_TOKEN_KEY);
}

export async function saveBasicCredentials(username: string, appPassword: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(BASIC_USER_KEY, username),
    SecureStore.setItemAsync(BASIC_PASSWORD_KEY, appPassword),
    SecureStore.setItemAsync(AUTH_MODE_KEY, 'basic'),
  ]);
}

export async function getBasicCredentials(): Promise<{ username: string; password: string } | null> {
  const username = await read(BASIC_USER_KEY);
  const password = await read(BASIC_PASSWORD_KEY);
  return username && password ? { username, password } : null;
}

export async function hasBasicCredentials(): Promise<boolean> {
  return (await getBasicCredentials()) !== null;
}

export async function getAuthMode(): Promise<AuthMode> {
  const value = await read(AUTH_MODE_KEY);
  if (value === 'basic' || value === 'bridge') return value;
  return 'token';
}

/** Builds the Authorization header for WordPress Application Passwords. */
export async function getBasicAuthorizationHeader(): Promise<string | null> {
  const credentials = await getBasicCredentials();
  if (!credentials) return null;
  return `Basic ${base64Encode(`${credentials.username}:${credentials.password}`)}`;
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    SecureStore.deleteItemAsync(BRIDGE_TOKEN_KEY),
    SecureStore.deleteItemAsync(BASIC_USER_KEY),
    SecureStore.deleteItemAsync(BASIC_PASSWORD_KEY),
    SecureStore.deleteItemAsync(AUTH_MODE_KEY),
  ]);
}

async function read(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

/** RFC 4648 Base64 encoder that does not rely on Buffer or btoa in Hermes. */
function base64Encode(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const low = input.charCodeAt(i + 1);
      code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
      i += 1;
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    output += alphabet[b0 >> 2];
    output += alphabet[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    output += b1 === undefined ? '=' : alphabet[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    output += b2 === undefined ? '=' : alphabet[b2 & 0x3f];
  }
  return output;
}
