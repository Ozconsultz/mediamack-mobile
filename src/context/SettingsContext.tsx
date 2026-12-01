import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { useServer } from './ServerContext';
import { authenticateWithBiometrics, isBiometricAvailable, watchAppBackground } from '@/lib/biometric';
import {
  clearCachedPushToken,
  getCachedPushToken,
  makePushIssue,
  pushIssueFromError,
  registerForPushNotifications,
  sendTestPush,
  syncPushToken,
  unregisterPushToken,
  watchPushTokenRotation,
  type PushIssue,
  type PushTestResult,
} from '@/lib/notifications';
import { getSettings, saveSettings, type AppSettings } from '@/lib/storage';

export type PushSetupStatus = 'idle' | 'registering' | 'ready' | 'error';

interface SettingsContextValue {
  settings: AppSettings;
  ready: boolean;
  biometricAvailable: boolean;
  locked: boolean;
  pushStatus: PushSetupStatus;
  /** Null when push is idle or fully registered. */
  pushIssue: PushIssue | null;
  pushCheckedAt?: string;
  retryPushRegistration: () => Promise<void>;
  resetPushRegistration: () => Promise<void>;
  testPush: () => Promise<PushTestResult>;
  update: (patch: Partial<AppSettings>) => Promise<void>;
  unlock: () => Promise<boolean>;
  lock: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);
const DEFAULTS: AppSettings = {
  biometricLock: false,
  notificationsEnabled: true,
  autoUpdateEnabled: true,
  aiAssistEnabled: false,
  aiProvider: 'pollinations',
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { user, loading: authLoading } = auth;
  const authReady = !authLoading;
  const { capabilities } = useServer();
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushSetupStatus>('idle');
  const [pushIssue, setPushIssue] = useState<PushIssue | null>(null);
  const [pushCheckedAt, setPushCheckedAt] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    Promise.all([getSettings(), isBiometricAvailable()]).then(([stored, available]) => {
      if (!active) return;
      setSettings({ ...DEFAULTS, ...stored });
      setBiometricAvailable(available);
      setLocked(stored.biometricLock && available);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!settings.biometricLock || !biometricAvailable) return;
    return watchAppBackground(() => setLocked(true));
  }, [settings.biometricLock, biometricAvailable]);

  const syncTokenAndMarkReady = useCallback(async (token: string, checkedAt = new Date().toISOString()) => {
    setPushStatus('registering');
    setPushIssue(null);
    setPushCheckedAt(checkedAt);
    try {
      const result = await syncPushToken(token);
      if (!result.registered) {
        // The server rejected this device token, so replaying it can never
        // succeed again. Drop the cached token and let the next registration
        // mint a fresh one instead of failing forever on the same dead token.
        clearCachedPushToken();
        setPushIssue({
          ...makePushIssue(
            'server-registration-failed',
            result.message || 'The server did not confirm device registration.',
          ),
          at: checkedAt,
        });
        setPushStatus('error');
        return;
      }
      setPushStatus('ready');
      setPushIssue(null);
    } catch (error) {
      setPushIssue({ ...pushIssueFromError(error), at: checkedAt });
      setPushStatus('error');
    }
  }, []);

  const attemptPushRegistration = useCallback(async () => {
    const checkedAt = new Date().toISOString();
    if (!ready || !authReady || !user) {
      setPushStatus('idle');
      setPushIssue(null);
      return;
    }
    if (!capabilities.push || !settings.notificationsEnabled) {
      setPushStatus('idle');
      setPushIssue(null);
      return;
    }

    setPushStatus('registering');
    setPushIssue(null);
    setPushCheckedAt(checkedAt);
    try {
      const result = await registerForPushNotifications();
      if (result.issue) {
        setPushIssue({ ...result.issue, at: checkedAt });
        setPushStatus('error');
        return;
      }
      const token = result.token ?? getCachedPushToken();
      if (!token) {
        setPushIssue({
          ...makePushIssue('no-token', 'No device token is available. Reopen the app and retry.'),
          at: checkedAt,
        });
        setPushStatus('error');
        return;
      }
      await syncTokenAndMarkReady(token, checkedAt);
    } catch (error) {
      setPushIssue({ ...pushIssueFromError(error), at: checkedAt });
      setPushStatus('error');
    }
  }, [
    ready,
    authReady,
    user?.id,
    capabilities.push,
    settings.notificationsEnabled,
    syncTokenAndMarkReady,
  ]);

  useEffect(() => {
    void attemptPushRegistration();
  }, [attemptPushRegistration]);

  useEffect(() => {
    if (!ready || !authReady || !user || !capabilities.push || !settings.notificationsEnabled) {
      return;
    }
    return watchPushTokenRotation((token) => {
      void syncTokenAndMarkReady(token);
    });
  }, [
    ready,
    authReady,
    user?.id,
    capabilities.push,
    settings.notificationsEnabled,
    syncTokenAndMarkReady,
  ]);

  useEffect(() => {
    if (!settings.notificationsEnabled || !capabilities.push) return;
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void attemptPushRegistration();
    });
    return () => listener.remove();
  }, [attemptPushRegistration, settings.notificationsEnabled, capabilities.push]);

  useEffect(() => {
    if (user || !authReady) return;
    if (getCachedPushToken()) void unregisterPushToken();
    setPushStatus('idle');
    setPushIssue(null);
    setPushCheckedAt(undefined);
  }, [user, authReady]);

  const update = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    if (patch.biometricLock && !(await isBiometricAvailable())) {
      throw new Error('No biometric or device passcode is configured on this device.');
    }
    await saveSettings(next);
    setSettings(next);
    if (patch.biometricLock === false) setLocked(false);
    if (patch.notificationsEnabled === false) {
      await unregisterPushToken();
      setPushStatus('idle');
      setPushIssue(null);
      setPushCheckedAt(undefined);
    }
  }, [settings]);

  const unlock = useCallback(async () => {
    const ok = await authenticateWithBiometrics();
    if (ok) setLocked(false);
    return ok;
  }, []);

  const resetPushRegistration = useCallback(async () => {
    setPushStatus('registering');
    setPushIssue(null);
    await unregisterPushToken();
    await attemptPushRegistration();
  }, [attemptPushRegistration]);

  const testPush = useCallback(async (): Promise<PushTestResult> => {
    if (pushStatus !== 'ready') {
      throw new Error('Complete push setup before sending a test notification.');
    }
    const result = await sendTestPush();
    if (!result.sent) throw new Error(result.message);
    return result;
  }, [pushStatus]);

  const value = useMemo(
    () => ({
      settings,
      ready,
      biometricAvailable,
      locked,
      pushStatus,
      pushIssue,
      pushCheckedAt,
      retryPushRegistration: attemptPushRegistration,
      resetPushRegistration,
      testPush,
      update,
      unlock,
      lock: () => setLocked(true),
    }),
    [
      settings,
      ready,
      biometricAvailable,
      locked,
      pushStatus,
      pushIssue,
      pushCheckedAt,
      attemptPushRegistration,
      resetPushRegistration,
      testPush,
      update,
      unlock,
    ],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside SettingsProvider');
  return context;
}
