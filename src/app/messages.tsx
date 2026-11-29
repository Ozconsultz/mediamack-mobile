import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ensureBridgeToken, friendlyBridgeError, getBridgeThreads, type BridgeThread } from '@/lib/bridge';
import { radius, spacing, useAppTheme } from '@/theme';

type BridgeState = 'checking' | 'ready' | 'error';

export default function MessagesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const auth = useAuth();
  const { user } = auth;
  const styles = makeStyles(theme);
  const [bridgeState, setBridgeState] = useState<BridgeState>('checking');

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

  const query = useQuery({
    queryKey: ['bridge-threads', user?.id ?? 0],
    queryFn: ({ signal }) => getBridgeThreads(signal),
    enabled: bridgeState === 'ready' && Boolean(user),
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={query.data?.threads ?? []}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <ThreadRow thread={item} onPress={() => router.push(`/messages/${item.id}`)} />}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <AppHeader
            title="Messages"
            subtitle="Your Gistwheel conversations"
            showBack
          />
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
          ) : bridgeState === 'checking' || query.isPending ? (
            <LoadingState label={bridgeState === 'checking' ? 'Checking Gistwheel connectionâ€¦' : 'Loading conversationsâ€¦'} />
          ) : query.isError ? (
            <BridgeErrorState
              message={friendlyBridgeError(query.error, 'Conversations could not be loaded. Please try again.')}
              onReconnect={() => void reconnect()}
            />
          ) : (
            <EmptyState title="No messages yet" message="Your Gistwheel conversations will appear here." />
          )
        }
      />
    </SafeAreaView>
  );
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
    errorWrap: { gap: spacing.sm, paddingTop: spacing.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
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
