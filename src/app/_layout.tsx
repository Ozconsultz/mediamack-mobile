import { useEffect } from 'react';
import { Linking } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { LockOverlay } from '@/components/LockOverlay';
import { OfflineBanner } from '@/components/OfflineBanner';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { AppProviders } from '@/providers/AppProviders';
import { startNotificationListeners } from '@/lib/notifications';
import { useAppTheme } from '@/theme';

function RootNavigator() {
  const router = useRouter();
  const theme = useAppTheme();

  useEffect(() => {
    return startNotificationListeners((url) => {
      if (!url) return;
      if (url.startsWith('http')) {
        router.push({ pathname: '/web', params: { url } });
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
