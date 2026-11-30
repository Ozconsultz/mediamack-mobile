import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useServer } from './ServerContext';
import { authenticateWithBiometrics, isBiometricAvailable, watchAppBackground } from '@/lib/biometric';
import { registerForPushNotifications, syncPushToken, unregisterPushToken } from '@/lib/notifications';
import { getSettings, saveSettings, type AppSettings } from '@/lib/storage';

interface SettingsContextValue {
  settings: AppSettings;
  ready: boolean;
  biometricAvailable: boolean;
  locked: boolean;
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
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { capabilities } = useServer();
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [locked, setLocked] = useState(false);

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

  useEffect(() => {
    if (!user || !settings.notificationsEnabled || !capabilities.push) return;
    registerForPushNotifications()
      .then((token) => (token ? syncPushToken(token) : undefined))
      .catch(() => undefined);
  }, [user?.id, settings.notificationsEnabled, capabilities.push]);

  useEffect(() => {
    if (!user || settings.notificationsEnabled || !capabilities.push) return;
    void unregisterPushToken().catch(() => undefined);
  }, [user?.id, settings.notificationsEnabled, capabilities.push]);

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
    () => ({ settings, ready, biometricAvailable, locked, update, unlock, lock: () => setLocked(true) }),
    [settings, ready, biometricAvailable, locked, update, unlock],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside SettingsProvider');
  return context;
}
