import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'mediamack.accessToken';
const REFRESH_TOKEN_KEY = 'mediamack.refreshToken';

/** Access tokens live in the secure keystore (Keychain / Keystore), never AsyncStorage. */
export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  return read(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return read(REFRESH_TOKEN_KEY);
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}

async function read(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}
