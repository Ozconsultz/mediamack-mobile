import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { EmptyState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import {
  getBridgeNotifications,
  markBridgeNotificationsRead,
  type BridgeNotification,
} from '@/lib/bridge';
import { formatDate } from '@/lib/html';
import { internalNotificationRoute } from '@/lib/notifications';
import {
  getMediamackNotifications,
  markMediamackNotificationsRead,
} from '@/lib/reviewNotifications';
import { getNotifications, markNotificationsRead, type StoredNotification } from '@/lib/storage';
import { spacing, useAppTheme } from '@/theme';

export default function NotificationsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<StoredNotification[]>([]);
  const [serverItems, setServerItems] = useState<StoredNotification[]>([]);
  const [mediamackItems, setMediamackItems] = useState<StoredNotification[]>([]);
  const [serverError, setServerError] = useState<string>();
  const [mediamackError, setMediamackError] = useState<string>();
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
      let active = true;
      void markNotificationsRead()
        .then(() => getNotifications())
        .then((localItems) => {
          if (active) setItems(localItems);
        })
        .catch(() => {
          if (active) setServerError('Local notifications could not be loaded.');
        });

      if (!user) {
        setServerItems([]);
        setMediamackItems([]);
        setServerError(undefined);
        setMediamackError(undefined);
        return () => {
          active = false;
        };
      }

      void getMediamackNotifications()
        .then(async (page) => {
          if (!active) return;
          setMediamackItems(page.items.map(toStoredMediamackNotification));
          const unreadIds = page.items.filter((item) => item.isUnread).map((item) => item.id);
          if (unreadIds.length === 0) {
            setMediamackError(undefined);
            return;
          }
          try {
            await markMediamackNotificationsRead(unreadIds);
            if (active) {
              setMediamackItems((current) => current.map((item) => ({ ...item, read: true })));
              setMediamackError(undefined);
            }
          } catch {
            if (active) {
              setMediamackError('Mediamack notifications loaded, but some could not be marked read.');
            }
          }
        })
        .catch(() => {
          if (active) {
            setMediamackError('Mediamack review notifications could not be reached. Update the companion plugin and retry.');
          }
        });

      void getBridgeNotifications({ limit: 100 })
        .then(async (page) => {
          if (!active) return;
          setServerItems(page.items.map((item) => ({ ...toStoredNotification(item), read: true })));
          setServerError(
            page.errors.length > 0
              ? 'Some activity sources are temporarily unavailable.'
              : undefined,
          );
          try {
            await markBridgeNotificationsRead(page.items);
          } catch {
            if (active) setServerError('Notifications loaded, but some could not be marked read.');
          }
        })
        .catch(() => {
          if (active) setServerError('Activity notifications could not be reached. Check your Gistwheel connection and retry.');
        });
      return () => {
        active = false;
      };
    }, [user?.id]),
  );

  const mergedItems = mergeInbox([...mediamackItems, ...serverItems], items);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={mergedItems}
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
            message="Activity and push notifications you receive will appear here."
          />
        }
        ListFooterComponent={
          serverError || mediamackError ? (
            <Text style={styles.error}>{[mediamackError, serverError].filter(Boolean).join(' ')}</Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

function toStoredNotification(item: BridgeNotification): StoredNotification {
  const title =
    item.title ||
    (item.actor && item.type ? `${item.actor} ${item.type}` : item.actor || 'Community activity');
  return {
    id: `server:${item.id}`,
    title,
    body: item.message,
    url: item.url,
    receivedAt: item.createdAt || new Date(0).toISOString(),
    read: !item.isUnread,
  };
}

function toStoredMediamackNotification(item: {
  id: string;
  title: string;
  message: string;
  url?: string;
  createdAt: string;
  isUnread: boolean;
}): StoredNotification {
  return {
    id: item.id,
    title: item.title || 'Mediamack activity',
    body: item.message,
    url: item.url,
    receivedAt: item.createdAt,
    read: !item.isUnread,
  };
}

function mergeInbox(
  serverItems: StoredNotification[],
  localItems: StoredNotification[],
): StoredNotification[] {
  const seen = new Set(
    serverItems.map((item) => `${item.title.trim().toLowerCase()}|${item.body.trim().toLowerCase()}`),
  );
  const uniqueLocal = localItems.filter((item) => {
    const key = `${item.title.trim().toLowerCase()}|${item.body.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...serverItems, ...uniqueLocal].sort(
    (left, right) => Date.parse(right.receivedAt) - Date.parse(left.receivedAt),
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
    error: { color: theme.textMuted, fontSize: 12, textAlign: 'center', padding: spacing.md },
  });
}
