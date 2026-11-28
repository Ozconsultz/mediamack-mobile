import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useSettings } from './SettingsContext';
import {
  downloadApk,
  getLatestRelease,
  installApk,
  isNewerVersion,
  type DownloadedApk,
} from '@/lib/updates';
import { getUpdateState, saveUpdateState } from '@/lib/storage';
import type { GithubRelease } from '@/lib/types';

export type UpdateCheckResult = 'update' | 'up-to-date' | 'dismissed' | 'offline';
export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'error';

interface UpdateContextValue {
  status: UpdateStatus;
  release: GithubRelease | null;
  progress: number;
  error: string;
  downloaded: boolean;
  visible: boolean;
  check: (options?: { automatic?: boolean }) => Promise<UpdateCheckResult>;
  install: () => Promise<void>;
  dismiss: () => void;
}

const UpdateContext = createContext<UpdateContextValue | null>(null);

export function UpdateProvider({ children }: { children: ReactNode }) {
  const { settings, ready: settingsReady } = useSettings();
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [release, setRelease] = useState<GithubRelease | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [downloaded, setDownloaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const apkRef = useRef<DownloadedApk | null>(null);
  const launchCheckedRef = useRef(false);
  /** Reuse an in-flight check so a manual tap never reports a false "up to date". */
  const inFlightRef = useRef<Promise<UpdateCheckResult> | null>(null);

  const check = useCallback(
    (options?: { automatic?: boolean }): Promise<UpdateCheckResult> => {
      if (inFlightRef.current) return inFlightRef.current;

      const run = async (): Promise<UpdateCheckResult> => {
        setVisible(true);
        setError('');
        setProgress(0);
        setStatus('checking');

        try {
          const latest = await getLatestRelease();
          if (!latest) {
            setVisible(false);
            setStatus('idle');
            return 'offline';
          }
          if (!isNewerVersion(latest.version) || !latest.apkUrl) {
            setRelease(null);
            setVisible(false);
            setStatus('idle');
            return 'up-to-date';
          }

          const state = await getUpdateState();
          if (options?.automatic && state.dismissedVersion === latest.version) {
            setRelease(null);
            setVisible(false);
            setStatus('idle');
            return 'dismissed';
          }

          setRelease(latest);
          await saveUpdateState({
            lastCheckedAt: new Date().toISOString(),
            lastSeenVersion: latest.version,
          });

          if (settings.autoUpdateEnabled) {
            setStatus('downloading');
            const apk = await downloadApk(latest.apkUrl, setProgress, latest.apkSize);
            apkRef.current = apk;
            setDownloaded(true);
          } else {
            apkRef.current = null;
            setDownloaded(false);
          }
          setStatus('ready');
          return 'update';
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : 'The update could not be prepared.');
          setStatus('error');
          return 'offline';
        }
      };

      const promise = run().finally(() => {
        inFlightRef.current = null;
      });
      inFlightRef.current = promise;
      return promise;
    },
    [settings.autoUpdateEnabled],
  );

  const install = useCallback(async () => {
    if (!release?.apkUrl) return;
    setStatus('installing');
    setError('');
    try {
      const apk =
        downloaded && apkRef.current
          ? apkRef.current
          : await downloadApk(release.apkUrl, setProgress, release.apkSize);
      apkRef.current = apk;
      setDownloaded(true);
      await installApk(apk);
      setVisible(false);
      setStatus('idle');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Install could not be started.');
      setStatus('error');
    }
  }, [downloaded, release]);

  const dismiss = useCallback(() => {
    if (release) void saveUpdateState({ dismissedVersion: release.version });
    setVisible(false);
    setStatus('idle');
  }, [release]);

  useEffect(() => {
    if (!settingsReady || launchCheckedRef.current) return;
    launchCheckedRef.current = true;
    void check({ automatic: true });
  }, [settingsReady, check]);

  const value = useMemo(
    () => ({
      status,
      release,
      progress,
      error,
      downloaded,
      visible,
      check,
      install,
      dismiss,
    }),
    [status, release, progress, error, downloaded, visible, check, install, dismiss],
  );

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdate(): UpdateContextValue {
  const context = useContext(UpdateContext);
  if (!context) throw new Error('useUpdate must be used inside UpdateProvider');
  return context;
}
