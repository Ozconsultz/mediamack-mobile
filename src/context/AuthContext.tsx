import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  login as apiLogin,
  loginWithAppPassword as apiLoginWithAppPassword,
  logout as apiLogout,
  register as apiRegister,
  restoreSession,
} from '@/lib/auth';
import { useServer } from './ServerContext';
import type { AuthMode } from '@/lib/token';
import type { AppUser } from '@/lib/types';

interface AuthContextValue {
  user: AppUser | null;
  mode: AuthMode;
  loading: boolean;
  signIn: (identifier: string, password: string, mode?: AuthMode) => Promise<void>;
  signUp: (input: { username: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: AppUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { capabilities } = useServer();
  const [user, setUser] = useState<AppUser | null>(null);
  const [mode, setMode] = useState<AuthMode>('token');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((session) => {
        if (!active) return;
        setUser(session?.user ?? null);
        if (session) setMode(session.mode);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (identifier: string, password: string, requestedMode?: AuthMode) => {
      const activeMode = requestedMode ?? (capabilities.tokenAuth ? 'token' : 'basic');
      const signedInUser =
        activeMode === 'basic'
          ? await apiLoginWithAppPassword(identifier.trim(), password)
          : await apiLogin(identifier, password);
      setUser(signedInUser);
      setMode(activeMode);
    },
    [capabilities.tokenAuth],
  );

  const signUp = useCallback(async (input: { username: string; email: string; password: string }) => {
    const signedInUser = await apiRegister(input);
    setUser(signedInUser);
    setMode('token');
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout(mode);
    setUser(null);
    setMode('token');
  }, [mode]);

  const value = useMemo(
    () => ({ user, mode, loading, signIn, signUp, signOut, setUser }),
    [user, mode, loading, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
