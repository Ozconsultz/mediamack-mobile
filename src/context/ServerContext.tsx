import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  detectServerCapabilities,
  type ServerCapabilities,
  type ServerDetectionStatus,
} from '@/lib/server';
import { getCachedServerCapabilities, saveCachedServerCapabilities } from '@/lib/storage';

interface ServerContextValue {
  capabilities: ServerCapabilities;
  /** True while the first or a subsequent detection is in flight. */
  loading: boolean;
  /** Explicit detection outcome; never inferred from plugin-free fallback values. */
  status: ServerDetectionStatus;
  refresh: () => Promise<void>;
}

const FALLBACK: ServerCapabilities = {
  plugin: false,
  applicationPasswords: false,
  tokenAuth: false,
  registration: false,
  pluginUploads: false,
  push: false,
  pushTest: false,
  aiAssist: false,
  memberSearch: false,
};

const ServerContext = createContext<ServerContextValue | null>(null);

export function ServerProvider({ children }: { children: ReactNode }) {
  const [capabilities, setCapabilities] = useState<ServerCapabilities>(
    () => getCachedServerCapabilities() ?? FALLBACK,
  );
  const [status, setStatus] = useState<ServerDetectionStatus>('detecting');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setStatus('detecting');
    setLoading(true);
    try {
      const detection = await detectServerCapabilities();
      if (detection.status === 'detected') {
        setCapabilities(detection.capabilities);
        saveCachedServerCapabilities(detection.capabilities);
      }
      // A failed check keeps the last successful capabilities so a transient
      // Cloudflare/API error cannot change the login mode mid-session.
      setStatus(detection.status);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void detectServerCapabilities().then((detection) => {
      if (!active) return;
      if (detection.status === 'detected') {
        setCapabilities(detection.capabilities);
        saveCachedServerCapabilities(detection.capabilities);
      }
      setStatus(detection.status);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({ capabilities, loading, status, refresh }),
    [capabilities, loading, status, refresh],
  );

  return <ServerContext.Provider value={value}>{children}</ServerContext.Provider>;
}

export function useServer(): ServerContextValue {
  const context = useContext(ServerContext);
  if (!context) throw new Error('useServer must be used inside ServerProvider');
  return context;
}
