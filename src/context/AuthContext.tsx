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
import { saveBridgeToken, type AuthMode } from '@/lib/token';
import type { AppUser } from '@/lib/types';
import { exchangeUnifiedAuth, type UnifiedAuthProvider } from '@/lib/unifiedAuth';

interface AuthContextValue {
  user: AppUser | null;
  mode: AuthMode;
  loading: boolean;
  signIn: (identifier: string, password: string, mode?: AuthMode) => Promise<void>;
  signInWithProvider: (
    provider: UnifiedAuthProvider,
    credential?: string | Record<string, unknown>,
  ) => Promise<void>;
  completeProviderSignIn: (token: string, user: AppUser) => Promise<void>;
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

  const signInWithProvider = useCallback(
    async (
      provider: UnifiedAuthProvider,
      credential?: string | Record<string, unknown>,
    ) => {
      const session = await exchangeUnifiedAuth(provider, credential);
      setUser(session.user);
      setMode(session.mode);
    },
    [],
  );

  const completeProviderSignIn = useCallback(async (token: string, user: AppUser) => {
    await saveBridgeToken(token);
    setUser(user);
    setMode('bridge');
  }, []);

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
    () => ({
      user,
      mode,
      loading,
      signIn,
      signInWithProvider,
      completeProviderSignIn,
      signUp,
      signOut,
      setUser,
    }),
    [user, mode, loading, signIn, signInWithProvider, completeProviderSignIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
