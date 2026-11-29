import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { EmptyState } from '@/components/ui';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { formatDate } from '@/lib/html';
import { internalNotificationRoute } from '@/lib/notifications';
import { getNotifications, markNotificationsRead, type StoredNotification } from '@/lib/storage';
import { spacing, useAppTheme } from '@/theme';

export default function NotificationsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const [items, setItems] = useState<StoredNotification[]>([]);
  const styles = makeStyles(theme);

  const open = (url?: string) => {
    if (!url) return;
    const internal = internalNotificationRoute(url);
    if (internal) {
      router.push(internal as Parameters<typeof router.push>[0]);
      return;
    }
    if (safeWebUrl(url)) void openExternalUrl(url);
  };

  useFocusEffect(
    useCallback(() => {
      markNotificationsRead().then(() => getNotifications()).then(setItems).catch(() => undefined);
    }, []),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            style={styles.item}
            onPress={() => open(item.url)}
          >
            <View style={styles.icon}>
              <Ionicons name="notifications" size={18} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
              <Text style={styles.date}>{formatDate(item.receivedAt)}</Text>
            </View>
          </Pressable>
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<AppHeader title="Notifications" subtitle="Recent activity" />}
        ListEmptyComponent={
          <EmptyState
            title="No notifications yet"
            message="Allow notifications in Settings to hear about new content and reviews."
          />
        }
      />
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    item: { flexDirection: 'row', gap: spacing.md, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: spacing.md, marginBottom: spacing.sm },
    icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    title: { color: theme.text, fontWeight: '700', fontSize: 14 },
    body: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
    date: { color: theme.textMuted, fontSize: 11, marginTop: 6 },
  });
}
