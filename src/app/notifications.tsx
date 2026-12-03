import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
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
  type MediamackNotification,
} from '@/lib/reviewNotifications';
import { getNotifications, markNotificationsRead, type StoredNotification } from '@/lib/storage';
import { spacing, useAppTheme } from '@/theme';

type InboxFilter = 'all' | 'unread';
type InboxGrouping = 'date' | 'source';
type NotificationRow =
  | { kind: 'section'; id: string; title: string }
  | { kind: 'notification'; id: string; item: StoredNotification };

export default function NotificationsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<StoredNotification[]>([]);
  const [serverItems, setServerItems] = useState<StoredNotification[]>([]);
  const [mediamackItems, setMediamackItems] = useState<StoredNotification[]>([]);
  const [bridgeSourceItems, setBridgeSourceItems] = useState<BridgeNotification[]>([]);
  const [mediamackSourceItems, setMediamackSourceItems] = useState<MediamackNotification[]>([]);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [grouping, setGrouping] = useState<InboxGrouping>('date');
  const [serverError, setServerError] = useState<string>();
  const [mediamackError, setMediamackError] = useState<string>();
  const styles = makeStyles(theme);

  const open = async (item: StoredNotification) => {
    if (!item.read) {
      try {
        if (item.id.startsWith('server:')) {
          const sourceItem = bridgeSourceItems.find(
            (notification) => `server:${notification.id}` === item.id,
          );
          if (sourceItem) await markBridgeNotificationsRead([sourceItem]);
          setServerItems((current) =>
            current.map((notification) =>
              notification.id === item.id ? { ...notification, read: true } : notification,
            ),
          );
        } else if (item.id.startsWith('mediamack:')) {
          const sourceItem = mediamackSourceItems.find(
            (notification) => `mediamack:${notification.id}` === item.id,
          );
          if (sourceItem) await markMediamackNotificationsRead([sourceItem.id]);
          setMediamackItems((current) =>
            current.map((notification) =>
              notification.id === item.id ? { ...notification, read: true } : notification,
            ),
          );
        } else {
          await markNotificationsRead([item.id]);
          setItems((current) =>
            current.map((notification) =>
              notification.id === item.id ? { ...notification, read: true } : notification,
            ),
          );
        }
      } catch {
        if (item.id.startsWith('server:')) {
          setServerError('This activity could not be marked as read.');
        } else if (item.id.startsWith('mediamack:')) {
          setMediamackError('This notification could not be marked as read.');
        }
      }
    }

    if (!item.url) return;
    const internal = internalNotificationRoute(item.url);
    if (internal) {
      router.push(internal as Parameters<typeof router.push>[0]);
      return;
    }
    if (safeWebUrl(item.url)) void openExternalUrl(item.url);
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getNotifications()
        .then((localItems) => {
          if (active) setItems(localItems);
        })
        .catch(() => {
          if (active) setServerError('Local notifications could not be loaded.');
        });

      if (!user) {
        setServerItems([]);
        setMediamackItems([]);
        setBridgeSourceItems([]);
        setMediamackSourceItems([]);
        setServerError(undefined);
        setMediamackError(undefined);
        return () => {
          active = false;
        };
      }

      void getMediamackNotifications()
        .then((page) => {
          if (!active) return;
          setMediamackSourceItems(page.items);
          setMediamackItems(page.items.map(toStoredMediamackNotification));
          setMediamackError(undefined);
        })
        .catch(() => {
          if (active) {
            setMediamackError('Mediamack review notifications could not be reached. Update the companion plugin and retry.');
          }
        });

      void getBridgeNotifications({ limit: 100 })
        .then((page) => {
          if (!active) return;
          setBridgeSourceItems(page.items);
          setServerItems(page.items.map(toStoredNotification));
          setServerError(
            page.errors.length > 0
              ? 'Some activity sources are temporarily unavailable.'
              : undefined,
          );
        })
        .catch(() => {
          if (active) {
            setServerError('Activity notifications could not be reached. Check your Gistwheel connection and retry.');
          }
        });
      return () => {
        active = false;
      };
    }, [user?.id]),
  );

  const mergedItems = useMemo(
    () => mergeInbox([...mediamackItems, ...serverItems], items),
    [items, mediamackItems, serverItems],
  );
  const unreadCount = mergedItems.filter((item) => !item.read).length;
  const visibleItems = filter === 'unread'
    ? mergedItems.filter((item) => !item.read)
    : mergedItems;
  const rows = useMemo(
    () => grouping === 'date' ? groupInboxByDate(visibleItems) : groupInboxBySource(visibleItems),
    [grouping, visibleItems],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item: row }) => row.kind === 'section' ? (
          <Text style={styles.sectionTitle}>{row.title}</Text>
        ) : (
          <Pressable
            style={[styles.item, !row.item.read && styles.unreadItem]}
            onPress={() => void open(row.item)}
            accessibilityRole="button"
          >
            <View style={styles.icon}>
              <Ionicons name="notifications" size={18} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>{row.item.title}</Text>
                {!row.item.read ? <View style={styles.unreadDot} /> : null}
              </View>
              <Text style={styles.body}>{row.item.body}</Text>
              <Text style={styles.date}>{formatDate(row.item.receivedAt)}</Text>
            </View>
          </Pressable>
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Notifications"
              subtitle={`Your activity, grouped by ${grouping}`}
            />
            <View style={styles.filterRow}>
              <FilterButton
                label={`All · ${mergedItems.length}`}
                selected={filter === 'all'}
                onPress={() => setFilter('all')}
                styles={styles}
              />
              <FilterButton
                label={`Unread · ${unreadCount}`}
                selected={filter === 'unread'}
                onPress={() => setFilter('unread')}
                styles={styles}
              />
            </View>
            <View style={styles.groupingRow}>
              <Text style={styles.groupingLabel}>Group by</Text>
              <FilterButton
                label="Date"
                selected={grouping === 'date'}
                onPress={() => setGrouping('date')}
                styles={styles}
              />
              <FilterButton
                label="Source"
                selected={grouping === 'source'}
                onPress={() => setGrouping('source')}
                styles={styles}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            title={filter === 'unread' ? 'You’re all caught up' : 'No notifications yet'}
            message={
              filter === 'unread'
                ? 'Unread notifications will appear here.'
                : 'Activity and push notifications you receive will appear here.'
            }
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

function FilterButton({
  label,
  selected,
  onPress,
  styles,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <Pressable
      style={[styles.filterChip, selected && styles.selectedFilterChip]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.filterText, selected && styles.selectedFilterText]}>{label}</Text>
    </Pressable>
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
    source: item.source,
  };
}

function toStoredMediamackNotification(item: MediamackNotification): StoredNotification {
  return {
    id: `mediamack:${item.id}`,
    title: item.title || 'Mediamack activity',
    body: item.message,
    url: item.url,
    receivedAt: item.createdAt,
    read: !item.isUnread,
    source: 'mediamack',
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
  return [...serverItems, ...uniqueLocal.map((item) => ({
    ...item,
    source: item.source ?? 'device',
  }))].sort(
    (left, right) => safeTimestamp(right.receivedAt) - safeTimestamp(left.receivedAt),
  );
}

function groupInboxByDate(items: StoredNotification[], now = new Date()): NotificationRow[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 24 * 60 * 60 * 1000;
  const groups = new Map<string, StoredNotification[]>();

  for (const item of items) {
    const date = new Date(safeTimestamp(item.receivedAt));
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const title = day >= today ? 'Today' : day >= yesterday ? 'Yesterday' : 'Earlier';
    const group = groups.get(title) ?? [];
    group.push(item);
    groups.set(title, group);
  }

  const rows: NotificationRow[] = [];
  for (const title of ['Today', 'Yesterday', 'Earlier']) {
    const group = groups.get(title);
    if (!group?.length) continue;
    rows.push({ kind: 'section', id: `section:${title}`, title });
    rows.push(...group.map((item) => ({ kind: 'notification' as const, id: item.id, item })));
  }
  return rows;
}

function groupInboxBySource(items: StoredNotification[]): NotificationRow[] {
  const groups = new Map<string, StoredNotification[]>();
  for (const item of items) {
    const source = notificationSourceLabel(item.source);
    const group = groups.get(source) ?? [];
    group.push(item);
    groups.set(source, group);
  }

  const sortedGroups = [...groups.entries()].sort(
    ([, left], [, right]) => safeTimestamp(right[0]?.receivedAt ?? '') - safeTimestamp(left[0]?.receivedAt ?? ''),
  );
  const rows: NotificationRow[] = [];
  for (const [title, group] of sortedGroups) {
    rows.push({ kind: 'section', id: `source:${title}`, title: `${title} · ${group.length}` });
    rows.push(...group.map((item) => ({ kind: 'notification' as const, id: item.id, item })));
  }
  return rows;
}

function notificationSourceLabel(source: StoredNotification['source']): string {
  switch (source) {
    case 'buddynext':
      return 'Gistwheel community activity';
    case 'jetonomy':
      return 'Community discussions';
    case 'mvs':
      return 'Community media';
    case 'mediamack':
      return 'Mediamack reviews';
    default:
      return 'On this device';
  }
}

function safeTimestamp(value: string): number {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    filterRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    groupingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    groupingLabel: { color: theme.textMuted, fontSize: 12, fontWeight: '700', marginRight: spacing.xs },
    filterChip: { borderWidth: 1, borderColor: theme.border, borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, backgroundColor: theme.surface },
    selectedFilterChip: { backgroundColor: theme.primary, borderColor: theme.primary },
    filterText: { color: theme.textMuted, fontSize: 12, fontWeight: '700' },
    selectedFilterText: { color: '#FFFFFF' },
    sectionTitle: { color: theme.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: spacing.sm, marginBottom: spacing.xs },
    item: { flexDirection: 'row', gap: spacing.md, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: spacing.md, marginBottom: spacing.sm },
    unreadItem: { borderColor: theme.primary },
    icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    title: { color: theme.text, fontWeight: '700', fontSize: 14, flex: 1 },
    unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: theme.primary },
    body: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
    date: { color: theme.textMuted, fontSize: 11, marginTop: 6 },
    error: { color: theme.textMuted, fontSize: 12, textAlign: 'center', padding: spacing.md },
  });
}
