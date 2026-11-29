import type { ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/context/AuthContext';
import { ServerProvider } from '@/context/ServerContext';
import { SettingsProvider } from '@/context/SettingsContext';
import { UpdateProvider } from '@/context/UpdateContext';
import { mmkvPersister } from '@/lib/mmkv';

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: ONE_WEEK,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});


export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister: mmkvPersister,
            maxAge: ONE_WEEK,
            // Invalidates pre-1.4.8 caches that may contain malformed infinite
            // query payloads; the sanitizer in mmkvPersister handles new ones.
            buster: 'mediamack-query-v2',
            dehydrateOptions: {
              shouldDehydrateQuery: (query) => query.state.status === 'success',
            },
          }}
          onSuccess={() => queryClient.resumePausedMutations()}
        >
          <ServerProvider>
            <AuthProvider>
              <SettingsProvider>
                <UpdateProvider>
                  <StatusBar style="auto" />
                  {children}
                </UpdateProvider>
              </SettingsProvider>
            </AuthProvider>
          </ServerProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
