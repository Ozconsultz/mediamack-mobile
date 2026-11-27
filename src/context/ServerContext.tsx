import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { detectServerCapabilities, type ServerCapabilities } from '@/lib/server';

interface ServerContextValue {
  capabilities: ServerCapabilities;
  loading: boolean;
  refresh: () => Promise<void>;
}

const FALLBACK: ServerCapabilities = {
  plugin: false,
  applicationPasswords: false,
  tokenAuth: false,
  registration: false,
  pluginUploads: false,
  push: false,
};

const ServerContext = createContext<ServerContextValue | null>(null);

export function ServerProvider({ children }: { children: ReactNode }) {
  const [capabilities, setCapabilities] = useState<ServerCapabilities>(FALLBACK);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setCapabilities(await detectServerCapabilities());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    detectServerCapabilities()
      .then((detected) => {
        if (active) setCapabilities(detected);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(() => ({ capabilities, loading, refresh }), [capabilities, loading, refresh]);

  return <ServerContext.Provider value={value}>{children}</ServerContext.Provider>;
}

export function useServer(): ServerContextValue {
  const context = useContext(ServerContext);
  if (!context) throw new Error('useServer must be used inside ServerProvider');
  return context;
}
