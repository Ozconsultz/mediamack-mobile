import { useCallback, useEffect } from 'react';
import { Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LockOverlay } from '@/components/LockOverlay';
import { OfflineBanner } from '@/components/OfflineBanner';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { AppProviders } from '@/providers/AppProviders';
import { publishAuthCallbackUrl } from '@/lib/authCallback';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import {
  clearNotificationBadge,
  getInitialNotificationUrl,
  internalNotificationRoute,
  startNotificationListeners,
} from '@/lib/notifications';
import { useAppTheme } from '@/theme';

function RootNavigator() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useAppTheme();

  useEffect(() => {
    // The callback bus owns completion logic; the layout only forwards URLs.
    const handleLink = ({ url }: { url: string }) => {
      publishAuthCallbackUrl(url);
      const internal = internalNotificationRoute(url);
      if (internal) router.push(internal as Parameters<typeof router.push>[0]);
    };
    const subscription = Linking.addEventListener('url', handleLink);
    void Linking.getInitialURL().then((url) => {
      if (url) handleLink({ url });
    });

    return () => subscription.remove();
  }, [router]);

  const refreshIncomingNotification = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['local-notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['bridge-notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['bridge-threads'] });
    void queryClient.invalidateQueries({ queryKey: ['bridge-unread-message-count'] });
    void queryClient.invalidateQueries({ queryKey: ['bridge-thread'] });
  }, [queryClient]);

  useEffect(() => {
    const routeNotification = (url?: string) => {
      if (!url) return;
      const internal = internalNotificationRoute(url);
      if (internal) {
        if (internal.startsWith('/messages/')) void clearNotificationBadge();
        router.push(internal as Parameters<typeof router.push>[0]);
        return;
      }
      if (safeWebUrl(url)) void openExternalUrl(url);
    };

    const unsubscribe = startNotificationListeners(routeNotification, refreshIncomingNotification);
    void getInitialNotificationUrl().then(routeNotification);
    return unsubscribe;
  }, [router, refreshIncomingNotification]);

  return (
    <>
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
          animation: 'slide_from_right',
        }}
      />
      <LockOverlay />
      <UpdatePrompt />
    </>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <AppProviders>
        <RootNavigator />
      </AppProviders>
    </ErrorBoundary>
  );
}
