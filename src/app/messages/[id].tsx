import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { ErrorState, LoadingState } from '@/components/ui';
import {
  getBridgeThread,
  messageText,
  sendBridgeMessage,
  type BridgeMessage,
} from '@/lib/bridge';
import { radius, spacing, useAppTheme } from '@/theme';

export default function MessageThreadScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const styles = makeStyles(theme);

  const query = useQuery({
    queryKey: ['bridge-thread', id],
    queryFn: ({ signal }) => getBridgeThread(id, undefined, signal),
    enabled: id > 0,
  });

  const send = useMutation({
    mutationFn: (content: string) => sendBridgeMessage({ conversationId: id, content }),
    onSuccess: async () => {
      setDraft('');
      await queryClient.invalidateQueries({ queryKey: ['bridge-thread', id] });
      await queryClient.invalidateQueries({ queryKey: ['bridge-threads'] });
    },
  });

  if (query.isPending) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Loading conversation…" />
      </SafeAreaView>
    );
  }
  if (query.isError) {
    return (
      <SafeAreaView style={styles.safe}>
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Could not load this conversation.'}
          onRetry={() => query.refetch()}
        />
      </SafeAreaView>
    );
  }

  const messages = query.data?.messages ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <AppHeader title="Conversation" subtitle={`Thread ${id}`} showBack />
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {messages.length === 0 ? <Text style={styles.empty}>No messages in this thread yet.</Text> : null}
          {messages.map((message, index) => (
            <MessageBubble key={String(message.id ?? index)} message={message} />
          ))}
          {send.isError ? <Text style={styles.error}>{send.error instanceof Error ? send.error.message : 'Message not sent.'}</Text> : null}
        </ScrollView>

        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message…"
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

function MessageBubble({ message }: { message: BridgeMessage }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const mine = Boolean(message.viewerState?.isMine);
  const name = message.author?.displayName || message.author?.name || 'Member';

  return (
    <View style={[styles.bubbleRow, mine ? styles.mineRow : null]}>
      {!mine ? <Avatar name={name} uri={message.author?.avatarUrl} size={28} /> : null}
      <View style={[styles.bubble, mine ? styles.mineBubble : null]}>
        {!mine ? <Text style={styles.sender}>{name}</Text> : null}
        <Text style={mine ? styles.mineText : styles.theirText}>{messageText(message)}</Text>
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    screen: { flex: 1 },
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
    error: { color: '#B13A3A', fontSize: 12, marginBottom: spacing.sm },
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
