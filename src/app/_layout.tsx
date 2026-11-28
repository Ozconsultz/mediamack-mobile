import { useEffect } from 'react';
import { Alert, Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { LockOverlay } from '@/components/LockOverlay';
import { OfflineBanner } from '@/components/OfflineBanner';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { useAuth } from '@/context/AuthContext';
import { AppProviders } from '@/providers/AppProviders';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { startNotificationListeners } from '@/lib/notifications';
import { parseAuthCallbackUrl } from '@/lib/unifiedAuth';
import { useAppTheme } from '@/theme';

function RootNavigator() {
  const router = useRouter();
  const theme = useAppTheme();
  const { completeProviderSignIn } = useAuth();

  useEffect(() => {
    const handleAuthUrl = ({ url }: { url: string }) => {
      const session = parseAuthCallbackUrl(url);
      if (!session) return;
      if (session.error) {
        Alert.alert('Sign in failed', session.message ?? 'Please try again.');
        return;
      }
      if (!session.token || !session.user) return;
      void completeProviderSignIn(
        session.token,
        session.user,
        session.mode ?? 'token',
        session.refreshToken ?? '',
      );
    };
    const subscription = Linking.addEventListener('url', handleAuthUrl);
    void Linking.getInitialURL().then((url) => {
      if (url) handleAuthUrl({ url });
    });

    return () => subscription.remove();
  }, [completeProviderSignIn]);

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
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
