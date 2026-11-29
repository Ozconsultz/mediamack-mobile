import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  ensureBridgeToken,
  friendlyBridgeError,
  getBridgeThread,
  isMineMessage,
  messageText,
  normalizeBridgeMessage,
  sendBridgeMessage,
  type BridgeMessage,
} from '@/lib/bridge';
import { stripHtml } from '@/lib/html';
import { radius, spacing, useAppTheme } from '@/theme';

type BridgeState = 'checking' | 'ready' | 'error';

export default function MessageThreadScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [bridgeState, setBridgeState] = useState<BridgeState>('checking');
  const styles = makeStyles(theme);

  const auth = useAuth();
  const currentUserId = auth.user?.id;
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
  }, []);

  const query = useQuery({
    queryKey: ['bridge-thread', id],
    queryFn: ({ signal }) => getBridgeThread(id, undefined, signal),
    enabled: bridgeState === 'ready' && id > 0,
  });

  // Normalize defensively: upstream MVS fields and bridge normalizers vary.
  // Keep this hook above all early returns so React's hook order stays stable.
  const messages = useMemo(
    () =>
      (query.data?.messages ?? [])
        .map((raw, index) => normalizeBridgeMessage(raw, currentUserId, `thread-${id}-${index}`))
        .filter((message): message is BridgeMessage => Boolean(message)),
    [query.data?.messages, currentUserId, id],
  );

  const send = useMutation({
    mutationFn: (content: string) => sendBridgeMessage({ conversationId: id, content }),
    onSuccess: async () => {
      setDraft('');
      await queryClient.invalidateQueries({ queryKey: ['bridge-thread', id] });
      await queryClient.invalidateQueries({ queryKey: ['bridge-threads'] });
    },
  });

  const reconnect = async () => {
    setBridgeState('checking');
    send.reset();
    try {
      await refreshBridgeSession?.();
      const ok = await ensureBridgeToken();
      setBridgeState(ok ? 'ready' : 'error');
    } catch {
      setBridgeState('error');
    }
  };

  if (bridgeState === 'checking') {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Checking Gistwheel connectionâ€¦" />
      </SafeAreaView>
    );
  }
  if (bridgeState === 'error') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorWrap}>
          <ErrorState
            message={friendlyBridgeError(
              undefined,
              'The Gistwheel connection could not be established. Reconnect to view this conversation.',
            )}
          />
          <Button title="Reconnect Gistwheel" onPress={() => void reconnect()} variant="secondary" />
        </View>
      </SafeAreaView>
    );
  }
  if (query.isPending) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Loading conversationâ€¦" />
      </SafeAreaView>
    );
  }
  if (query.isError) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.errorWrap}>
          <ErrorState
            message={friendlyBridgeError(query.error, 'This conversation could not be loaded. Please try again.')}
          />
          <Button title="Reconnect Gistwheel" onPress={() => void reconnect()} variant="secondary" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <AppHeader title="Conversation" subtitle={`Thread ${id}`} showBack />
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {messages.length === 0 ? <Text style={styles.empty}>No messages in this thread yet.</Text> : null}
          {messages.map((message) => (
            <MessageBubble
              key={String(message.id)}
              message={message}
              currentUserId={currentUserId}
            />
          ))}
          {send.isError ? (
            <View style={styles.sendError}>
              <Text style={styles.error}>
                {friendlyBridgeError(send.error, 'Your message could not be sent. Please try again.')}
              </Text>
              <Pressable onPress={() => void reconnect()} accessibilityRole="button">
                <Text style={styles.reconnectText}>Reconnect Gistwheel</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a messageâ€¦"
            placeholderTextColor={theme.textMuted}
            style={styles.input}
            multiline
            maxLength={4000}
          />
          <Pressable
            onPress={() => draft.trim() && send.mutate(draft.trim())}
            disabled={!draft.trim() || send.isPending}
            style={({ pressed }) => [
              styles.send,
              { opacity: !draft.trim() || send.isPending || pressed ? 0.6 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

function MessageBubble({
  message,
  currentUserId,
}: {
  message: BridgeMessage;
  currentUserId?: number;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  // viewerState.isMine is often missing from MVS/Jetonomy payloads; the helper
  // falls back to explicit flags and sender-id comparison.
  const mine = isMineMessage(message, currentUserId);
  const name = message.author?.displayName || message.author?.name || 'Member';
  // Plain text is always rendered; strip HTML as an explicit fallback when the
  // normalized message has no plain text but still carries safe HTML.
  const text =
    messageText(message) ||
    stripHtml(typeof message.contentHtml === 'string' ? message.contentHtml : '') ||
    'Message';

  return (
    <View style={[styles.bubbleRow, mine ? styles.mineRow : null]}>
      {!mine ? <Avatar name={name} uri={message.author?.avatarUrl} size={28} /> : null}
      <View style={[styles.bubble, mine ? styles.mineBubble : null]}>
        {!mine ? <Text style={styles.sender}>{name}</Text> : null}
        <Text style={mine ? styles.mineText : styles.theirText}>{text}</Text>
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    screen: { flex: 1 },
    errorWrap: { gap: spacing.sm, paddingTop: spacing.md },
    list: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flexGrow: 1 },
    bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginBottom: spacing.sm },
    mineRow: { justifyContent: 'flex-end' },
    bubble: {
      maxWidth: '78%',
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    mineBubble: { backgroundColor: theme.primary, borderColor: theme.primary },
    sender: { color: theme.textMuted, fontSize: 11, marginBottom: 3 },
    theirText: { color: theme.text, fontSize: 14, lineHeight: 20 },
    mineText: { color: '#FFFFFF', fontSize: 14, lineHeight: 20 },
    empty: { color: theme.textMuted, textAlign: 'center', marginTop: spacing.xl },
    sendError: { marginBottom: spacing.sm, gap: 4 },
    error: { color: theme.danger, fontSize: 12 },
    reconnectText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      backgroundColor: theme.background,
      padding: spacing.md,
    },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      color: theme.text,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
    },
    send: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
