import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  login as apiLogin,
  loginWithAppPassword as apiLoginWithAppPassword,
  logout as apiLogout,
  register as apiRegister,
  restoreSession,
  upgradeBridgeSession,
} from '@/lib/auth';
import { useServer } from './ServerContext';
import { saveBridgeOnlySession, saveTokens, type AuthMode } from '@/lib/token';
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
  completeProviderSignIn: (
    token: string,
    user: AppUser,
    mode?: AuthMode,
    refreshToken?: string,
  ) => Promise<void>;
  completeSession: (user: AppUser, mode?: AuthMode) => void;
  refreshBridgeSession: () => Promise<boolean>;
  signUp: (input: { username: string; email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: AppUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { capabilities, status: serverStatus } = useServer();
  const [user, setUser] = useState<AppUser | null>(null);
  const [mode, setMode] = useState<AuthMode>('token');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    restoreSession()
      .then((session) => {
        if (!active) return;
        setUser(session?.user ?? null);
        if (session) {
          setMode(session.mode);
          if (session.mode === 'token') void upgradeBridgeSession();
        }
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
      // Application Password mode is only selectable after a successful site
      // check. Unknown/failed detection stays in token mode (or fails clearly)
      // instead of briefly presenting a Basic Auth form.
      if (!capabilities.tokenAuth && serverStatus !== 'detected') {
        throw new Error('The site connection could not be verified. Please try again.');
      }
      const activeMode = requestedMode ?? (capabilities.tokenAuth ? 'token' : 'basic');
      const signedInUser =
        activeMode === 'basic'
          ? await apiLoginWithAppPassword(identifier.trim(), password)
          : await apiLogin(identifier, password);
      setUser(signedInUser);
      setMode(activeMode);
      if (activeMode === 'token') void upgradeBridgeSession();
    },
    [capabilities.tokenAuth, serverStatus],
  );

  const signInWithProvider = useCallback(
    async (
      provider: UnifiedAuthProvider,
      credential?: string | Record<string, unknown>,
    ) => {
      const session = await exchangeUnifiedAuth(provider, credential);
      // Only an explicit bridge response is bridge-only; otherwise use the
      // plugin token session so reviews and other plugin routes keep working.
      const activeMode: AuthMode = session.mode === 'bridge' ? 'bridge' : 'token';
      setUser(session.user);
      setMode(activeMode);
      if (activeMode === 'token') await upgradeBridgeSession();
    },
    [],
  );

  const completeProviderSignIn = useCallback(
    async (
      token: string,
      user: AppUser,
      nextMode: AuthMode = 'token',
      refreshToken = '',
    ) => {
      if (nextMode === 'bridge') {
        // Legacy bridge-only handoff: keep this token out of plugin storage.
        await saveBridgeOnlySession(token);
        setUser(user);
        setMode('bridge');
        return;
      }

      // Social callbacks normally contain a plugin token. Bridge access is a
      // separate token, so wait for the upgrade before reporting completion.
      await saveTokens(token, refreshToken);
      setUser(user);
      setMode('token');
      await upgradeBridgeSession();
    },
    [],
  );

  const completeSession = useCallback((nextUser: AppUser, nextMode: AuthMode = 'token') => {
    setUser(nextUser);
    setMode(nextMode);
    if (nextMode === 'token') void upgradeBridgeSession();
  }, []);

  const refreshBridgeSession = useCallback(async () => upgradeBridgeSession(), []);

  const signUp = useCallback(async (input: { username: string; email: string; password: string }) => {
    const signedInUser = await apiRegister(input);
    setUser(signedInUser);
    setMode('token');
    void upgradeBridgeSession();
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
      completeSession,
      refreshBridgeSession,
      signUp,
      signOut,
      setUser,
    }),
    [
      user,
      mode,
      loading,
      signIn,
      signInWithProvider,
      completeProviderSignIn,
      completeSession,
      refreshBridgeSession,
      signUp,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
