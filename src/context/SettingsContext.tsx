import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { useServer } from './ServerContext';
import { authenticateWithBiometrics, isBiometricAvailable, watchAppBackground } from '@/lib/biometric';
import {
  getCachedPushToken,
  registerForPushNotifications,
  syncPushToken,
  unregisterPushToken,
} from '@/lib/notifications';
import { getSettings, saveSettings, type AppSettings } from '@/lib/storage';

export type PushSetupStatus = 'idle' | 'registering' | 'ready' | 'error';

interface SettingsContextValue {
  settings: AppSettings;
  ready: boolean;
  biometricAvailable: boolean;
  locked: boolean;
  pushStatus: PushSetupStatus;
  retryPushRegistration: () => Promise<void>;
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

  const attemptPushRegistration = useCallback(async () => {
    if (!authReady || !user || !settings.notificationsEnabled || !capabilities.push) {
      setPushStatus('idle');
      return;
    }
    setPushStatus('registering');
    try {
      const token = (await registerForPushNotifications()) ?? getCachedPushToken();
      if (!token) {
        setPushStatus('error');
        return;
      }
      await syncPushToken(token);
      setPushStatus('ready');
    } catch {
      setPushStatus('error');
    }
  }, [authReady, user?.id, settings.notificationsEnabled, capabilities.push]);

  useEffect(() => {
    void attemptPushRegistration();
  }, [attemptPushRegistration]);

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
  }, [user, authReady]);

  const update = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    if (patch.biometricLock && !(await isBiometricAvailable())) {
      throw new Error('No biometric or device passcode is configured on this device.');
    }
    await saveSettings(next);
    setSettings(next);
    if (patch.biometricLock === false) setLocked(false);
  }, [settings]);

  const unlock = useCallback(async () => {
    const ok = await authenticateWithBiometrics();
    if (ok) setLocked(false);
    return ok;
  }, []);

  const value = useMemo(
    () => ({
      settings,
      ready,
      biometricAvailable,
      locked,
      pushStatus,
      retryPushRegistration: attemptPushRegistration,
      update,
      unlock,
      lock: () => setLocked(true),
    }),
    [settings, ready, biometricAvailable, locked, pushStatus, attemptPushRegistration, update, unlock],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside SettingsProvider');
  return context;
}
