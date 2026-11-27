import * as LocalAuthentication from 'expo-local-authentication';
import { AppState, type AppStateStatus } from 'react-native';

export async function isBiometricAvailable(): Promise<boolean> {
  try {
    const [hasHardware, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return hasHardware && enrolled;
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(
  reason = 'Unlock Mediamack',
): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      fallbackLabel: 'Use device passcode',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/** Locks the app when it leaves the foreground. Returns an unsubscribe function. */
export function watchAppBackground(onBackground: () => void): () => void {
  let previous = (AppState.currentState ?? 'active') as AppStateStatus;
  const subscription = AppState.addEventListener('change', (next) => {
    if ((previous === 'active' && next === 'background') || next === 'inactive') {
      onBackground();
    }
    previous = next;
  });
  return () => subscription.remove();
}
