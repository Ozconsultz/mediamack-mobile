import { useEffect } from 'react';
import { Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LockOverlay } from '@/components/LockOverlay';
import { OfflineBanner } from '@/components/OfflineBanner';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { AppProviders } from '@/providers/AppProviders';
import { publishAuthCallbackUrl } from '@/lib/authCallback';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { startNotificationListeners } from '@/lib/notifications';
import { useAppTheme } from '@/theme';

function RootNavigator() {
  const router = useRouter();
  const theme = useAppTheme();

  useEffect(() => {
    // The callback bus owns completion logic; the layout only forwards URLs.
    const handleAuthUrl = ({ url }: { url: string }) => {
      publishAuthCallbackUrl(url);
    };
    const subscription = Linking.addEventListener('url', handleAuthUrl);
    void Linking.getInitialURL().then((url) => {
      if (url) publishAuthCallbackUrl(url);
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    return startNotificationListeners((url) => {
      if (!url) return;
      if (safeWebUrl(url)) {
        void openExternalUrl(url);
      } else if (url.startsWith('/')) {
        router.push(url as Parameters<typeof router.push>[0]);
      } else {
        void Linking.openURL(url);
      }
    });
  }, [router]);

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
