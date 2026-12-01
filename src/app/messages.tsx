import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { setMessageBadgeCount } from '@/lib/notifications';
import {
  ensureBridgeToken,
  friendlyBridgeError,
  getBridgeThreads,
  normalizeBridgeThread,
  type BridgeThread,
  type BridgeThreadPage,
} from '@/lib/bridge';
import { asArray } from '@/lib/guards';
import { spacing, useAppTheme } from '@/theme';

type BridgeState = 'checking' | 'ready' | 'error';

export default function MessagesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const auth = useAuth();
  const { user } = auth;
  const { capabilities } = useServer();
  const styles = makeStyles(theme);
  const [bridgeState, setBridgeState] = useState<BridgeState>('checking');
  const [search, setSearch] = useState('');
  const [screenFocused, setScreenFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, []),
  );

  // Other AuthContext versions may expose a manual bridge refresh; optional
  // access keeps this screen compatible with either shape.
  const refreshBridgeSession = (
    auth as unknown as { refreshBridgeSession?: () => Promise<unknown> | void }
  ).refreshBridgeSession;

  useEffect(() => {
    let active = true;
    void ensureBridgeToken()
      .then((ok) => {
        if (active) setBridgeState(ok ? 'ready' : 'error');
      })
      .catch(() => {
        if (active) setBridgeState('error');
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const reconnect = async () => {
    setBridgeState('checking');
    try {
      await refreshBridgeSession?.();
      const ok = await ensureBridgeToken();
      setBridgeState(ok ? 'ready' : 'error');
    } catch {
      setBridgeState('error');
    }
  };

  const threads = useInfiniteQuery({
    queryKey: ['bridge-threads', user?.id ?? 0],
    queryFn: ({ pageParam, signal }) =>
      getBridgeThreads({ page: Number(pageParam ?? 1), perPage: 30, signal }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const safePages = asArray<BridgeThreadPage>(pages);
      return last?.hasMore ? (last.page ?? safePages.length) + 1 : undefined;
    },
    enabled: bridgeState === 'ready' && Boolean(user),
    staleTime: 30 * 1000,
    refetchInterval: screenFocused && bridgeState === 'ready' ? 15000 : false,
    refetchIntervalInBackground: false,
  });

  const allThreads = useMemo(() => {
    const pages = asArray<BridgeThreadPage>(threads.data?.pages);
    return pages.flatMap((page) =>
      asArray<unknown>(page?.threads)
        .map((thread) => normalizeBridgeThread(thread))
        .filter((thread): thread is BridgeThread => Boolean(thread)),
    );
  }, [threads.data]);
  const term = search.trim().toLowerCase();
  const visibleThreads = useMemo(() => {
    if (!term) return allThreads;
    return allThreads.filter((thread) =>
      threadSearchText(thread).toLowerCase().includes(term),
    );
  }, [allThreads, term]);

  useEffect(() => {
    if (bridgeState !== 'ready') return;
    const unread = allThreads.reduce(
      (total, thread) => total + Math.max(0, Number(thread.unreadCount ?? 0) || 0),
      0,
    );
    void setMessageBadgeCount(unread);
  }, [allThreads, bridgeState]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={visibleThreads}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <ThreadRow thread={item} onPress={() => router.push(`/messages/${item.id}`)} />
        )}
        contentContainerStyle={styles.content}
        refreshing={threads.isRefetching}
        onRefresh={() => void threads.refetch()}
        onEndReached={() => {
          if (visibleThreads.length === allThreads.length && threads.hasNextPage && !threads.isFetchingNextPage) {
            void threads.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Messages"
              subtitle="Across Mediamack and Gistwheel"
              showBack
              actions={
                capabilities.memberSearch && bridgeState === 'ready' ? (
                  <Pressable
                    onPress={() => router.push('/messages/new')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="New message"
                    style={styles.newButton}
                  >
                    <Ionicons name="create-outline" size={22} color={theme.primary} />
                  </Pressable>
                ) : null
              }
            />
            <View style={styles.searchRow}>
              <Ionicons name="search-outline" size={17} color={theme.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search loaded conversations"
                placeholderTextColor={theme.textMuted}
                style={styles.searchInput}
                autoCorrect={false}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>
        }
        ListFooterComponent={
          threads.hasNextPage ? (
            <View style={styles.footer}>
              <Button
                title={threads.isFetchingNextPage ? 'Loading more…' : 'Load older conversations'}
                variant="secondary"
                loading={threads.isFetchingNextPage}
                disabled={threads.isFetchingNextPage}
                onPress={() => void threads.fetchNextPage()}
              />
            </View>
          ) : null
        }
        ListEmptyComponent={
          bridgeState === 'error' ? (
            <BridgeErrorState
              message={friendlyBridgeError(
                undefined,
                'The Gistwheel connection could not be established. Reconnect to view your conversations.',
              )}
              onReconnect={() => void reconnect()}
            />
          ) : !user ? (
            <EmptyState title="Sign in to see messages" message="Sign in to your Gistwheel account to view conversations." />
          ) : bridgeState === 'checking' || threads.isPending ? (
            <LoadingState label={bridgeState === 'checking' ? 'Checking Gistwheel connection…' : 'Loading conversations…'} />
          ) : threads.isError ? (
            <BridgeErrorState
              message={friendlyBridgeError(threads.error, 'Conversations could not be loaded. Please try again.')}
              onReconnect={() => void reconnect()}
            />
          ) : term ? (
            <EmptyState title="No matches" message={`No conversations match “${search.trim()}”.`} />
          ) : (
            <EmptyState title="No messages yet" message="Your Gistwheel conversations will appear here." />
          )
        }
      />
    </SafeAreaView>
  );
}

function threadSearchText(value: unknown): string {
  const thread = value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
  const rawParticipants = Array.isArray(thread.participants) ? thread.participants : [];
  const participants = rawParticipants
    .map((person) => {
      const record = person && typeof person === 'object' && !Array.isArray(person)
        ? (person as Record<string, unknown>)
        : {};
      return [readText(record.displayName), readText(record.name)].filter(Boolean).join(' ');
    })
    .join(' ');
  return [readText(thread.title), readText(thread.preview), participants].filter(Boolean).join(' ');
}

function readText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of ['rendered', 'text', 'value']) {
      if (typeof record[key] === 'string') return record[key] as string;
    }
  }
  return '';
}

function BridgeErrorState({ message, onReconnect }: { message: string; onReconnect: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.errorWrap}>
      <ErrorState message={message} />
      <Button title="Reconnect Gistwheel" onPress={onReconnect} variant="secondary" />
    </View>
  );
}

function ThreadRow({ thread, onPress }: { thread: BridgeThread; onPress: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const participant = thread.participants?.[0];
  const title = thread.title || participant?.displayName || participant?.name || 'Conversation';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.9 : 1 }]}
      android_ripple={{ color: theme.surfaceAlt }}
    >
      <Avatar name={title} uri={participant?.avatarUrl} size={42} />
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {thread.lastActivity ? <Text style={styles.time}>{shortDate(thread.lastActivity)}</Text> : null}
        </View>
        <Text style={styles.preview} numberOfLines={2}>{thread.preview || 'Open conversation'}</Text>
      </View>
      {Number(thread.unreadCount ?? 0) > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{thread.unreadCount}</Text>
        </View>
      ) : (
        <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
      )}
    </Pressable>
  );
}

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))}m`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)}h`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    newButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      paddingHorizontal: spacing.md,
      minHeight: 44,
      marginBottom: spacing.md,
    },
    searchInput: { flex: 1, color: theme.text, fontSize: 14, paddingVertical: spacing.sm },
    footer: { marginBottom: spacing.md },
    errorWrap: { gap: spacing.sm, paddingTop: spacing.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    rowBody: { flex: 1 },
    rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
    title: { color: theme.text, fontWeight: '800', fontSize: 14, flex: 1 },
    time: { color: theme.textMuted, fontSize: 11 },
    preview: { color: theme.textMuted, fontSize: 12, marginTop: 4 },
    badge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 5,
    },
    badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  });
}
