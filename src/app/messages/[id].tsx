import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  ensureBridgeToken,
  friendlyBridgeError,
  getBridgeThread,
  isMineMessage,
  markBridgeThreadRead,
  messageText,
  normalizeBridgeMessage,
  sendBridgeMessage,
  type BridgeMember,
  type BridgeMessage,
  type BridgeMessagePage,
} from '@/lib/bridge';
import { asArray } from '@/lib/guards';
import { stripHtml } from '@/lib/html';
import { clearDraft, getDraft, saveDraft } from '@/lib/storage';
import { radius, spacing, useAppTheme } from '@/theme';

type BridgeState = 'checking' | 'ready' | 'error';

const QUICK_REPLIES = [
  { label: 'Thanks', text: 'Thanks for the update — I appreciate it.' },
  { label: 'Ask', text: 'Could you share a bit more detail?' },
  { label: 'Follow up', text: 'I’ll take a look and follow up shortly.' },
] as const;

interface MessagePages {
  pages: BridgeMessagePage[];
  pageParams: unknown[];
}

type ThreadRow =
  | { kind: 'divider'; id: string; label: string }
  | {
      kind: 'message';
      id: string;
      message: BridgeMessage;
      mine: boolean;
      name: string;
      grouped: boolean;
      tail: boolean;
    };

interface ThreadEntry {
  message: BridgeMessage;
  at: number;
  day: string;
  mine: boolean;
  senderId: string;
  name: string;
}

type DeliveryIcon = 'time-outline' | 'checkmark' | 'checkmark-done';

export default function MessageThreadScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const draftKey = `message-thread:${id}`;
  const [draft, setDraft] = useState('');
  const draftHydrated = useRef(false);
  const [bridgeState, setBridgeState] = useState<BridgeState>('checking');
  const [screenFocused, setScreenFocused] = useState(true);
  const styles = makeStyles(theme);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const stickToBottom = useRef(true);

  const auth = useAuth();
  const currentUserId = auth.user?.id;
  // Other AuthContext versions may expose a manual bridge refresh; optional
  // access keeps this screen compatible with either shape.
  const refreshBridgeSession = (
    auth as unknown as { refreshBridgeSession?: () => Promise<unknown> | void }
  ).refreshBridgeSession;

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, []),
  );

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

  useEffect(() => {
    stickToBottom.current = true;
  }, [id]);

  useEffect(() => {
    draftHydrated.current = false;
    setDraft(getDraft(draftKey));
    draftHydrated.current = true;
  }, [draftKey]);

  useEffect(() => {
    if (draftHydrated.current) saveDraft(draftKey, draft);
  }, [draft, draftKey]);

  const threadKey = useMemo(() => ['bridge-thread', id] as const, [id]);
  const messages = useInfiniteQuery({
    queryKey: threadKey,
    queryFn: ({ pageParam, signal }) =>
      getBridgeThread(id, { before: pageParam as string | undefined, perPage: 30, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last?.hasMore && last.nextCursor ? last.nextCursor : undefined),
    enabled: bridgeState === 'ready' && id > 0,
    staleTime: 30 * 1000,
    refetchInterval: screenFocused && bridgeState === 'ready' ? 5000 : false,
    refetchIntervalInBackground: false,
  });

  // Opening a thread is an explicit read action. The bridge call is
  // best-effort; an older server silently ignores it.
  useEffect(() => {
    if (bridgeState !== 'ready' || id <= 0) return;
    let active = true;
    void markBridgeThreadRead(id)
      .then(() => {
        if (active) void queryClient.invalidateQueries({ queryKey: ['bridge-threads'] });
      })
      .catch(() => {
        // Read receipts must never block the conversation view.
      });
    return () => {
      active = false;
    };
  }, [bridgeState, id, queryClient]);

  // Normalize defensively: upstream MVS fields and bridge normalizers vary.
  const normalized = useMemo(() => {
    const pages = asArray<BridgeMessagePage>(messages.data?.pages);
    const newestFirst = pages
      .flatMap((page) => asArray<unknown>(page?.messages))
      .map((raw, index) => normalizeBridgeMessage(raw, currentUserId, `thread-${id}-${index}`))
      .filter((message): message is BridgeMessage => Boolean(message));
    // MVS returns newest-first pages. Chat views read oldest-to-newest.
    return newestFirst.reverse();
  }, [messages.data?.pages, currentUserId, id]);

  const rows = useMemo(() => buildThreadRows(normalized, currentUserId), [normalized, currentUserId]);

  const send = useMutation({
    mutationFn: (content: string) => sendBridgeMessage({ conversationId: id, content }),
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey: threadKey });
      const previous = queryClient.getQueryData<MessagePages>(threadKey);
      const pendingId = `pending-${Date.now()}`;
      const optimistic: BridgeMessage = {
        id: pendingId,
        content,
        createdAt: new Date().toISOString(),
        author: {
          id: currentUserId,
          displayName: auth.user?.displayName || auth.user?.username || 'You',
        } satisfies BridgeMember,
        viewerState: { isMine: true },
        pending: true,
      };
      queryClient.setQueryData<MessagePages>(threadKey, (current) => {
        if (!current) {
          return { pages: [{ messages: [optimistic], hasMore: false }], pageParams: [] };
        }
        const pages = asArray<BridgeMessagePage>(current.pages);
        const [first, ...rest] = pages;
        const firstMessages = asArray<BridgeMessage>(first?.messages);
        return {
          ...current,
          pages: [
            {
              ...(first ?? {}),
              messages: [optimistic, ...firstMessages],
              hasMore: Boolean(first?.hasMore),
            },
            ...rest,
          ],
        };
      });
      stickToBottom.current = true;
      return { previous, pendingId };
    },
    onSuccess: async (_result, _content, context) => {
      clearDraft(draftKey);
      setDraft('');
      if (context?.pendingId) {
        queryClient.setQueryData<MessagePages>(threadKey, (current) =>
          removePendingMessage(current, context.pendingId),
        );
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: threadKey }),
        queryClient.invalidateQueries({ queryKey: ['bridge-threads'] }),
      ]);
    },
    onError: (_error, _content, context) => {
      if (context?.previous) queryClient.setQueryData(threadKey, context.previous);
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

  const handleContentSizeChange = useCallback(() => {
    if (stickToBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
  }, []);

  const submit = () => {
    const content = draft.trim();
    if (!content || send.isPending) return;
    stickToBottom.current = true;
    send.mutate(content);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
      >
        <AppHeader title="Conversation" subtitle={`Thread ${id || '—'}`} showBack />

        {bridgeState === 'checking' ? (
          <LoadingState label="Checking Gistwheel connection…" />
        ) : bridgeState === 'error' ? (
          <BridgeErrorState
            message={friendlyBridgeError(
              undefined,
              'The Gistwheel connection could not be established. Reconnect to view this conversation.',
            )}
            onReconnect={() => void reconnect()}
          />
        ) : messages.isPending ? (
          <LoadingState label="Loading conversation…" />
        ) : messages.isError ? (
          <BridgeErrorState
            message={friendlyBridgeError(messages.error, 'This conversation could not be loaded. Please try again.')}
            onReconnect={() => void reconnect()}
          />
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={handleContentSizeChange}
              onScroll={(event) => {
                const { contentSize, contentOffset, layoutMeasurement } = event.nativeEvent;
                const distance = contentSize.height - contentOffset.y - layoutMeasurement.height;
                stickToBottom.current = distance < 140;
              }}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
            >
              {messages.hasNextPage ? (
                <View style={styles.loadOlder}>
                  <Button
                    title={messages.isFetchingNextPage ? 'Loading older…' : 'Load older messages'}
                    variant="secondary"
                    loading={messages.isFetchingNextPage}
                    disabled={messages.isFetchingNextPage}
                    onPress={() => {
                      stickToBottom.current = false;
                      void messages.fetchNextPage();
                    }}
                  />
                </View>
              ) : null}

              {rows.length === 0 ? (
                <Text style={styles.empty}>No messages in this thread yet.</Text>
              ) : null}

              {rows.map((row) =>
                row.kind === 'divider' ? (
                  <View key={row.id} style={styles.divider}>
                    <Text style={styles.dividerText}>{row.label}</Text>
                  </View>
                ) : (
                  <MessageBubble
                    key={row.id}
                    message={row.message}
                    mine={row.mine}
                    name={row.name}
                    grouped={row.grouped}
                    tail={row.tail}
                  />
                ),
              )}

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
              {draft.trim() ? null : (
                <View style={styles.quickReplies}>
                  {QUICK_REPLIES.map((reply) => (
                    <Pressable
                      key={reply.label}
                      onPress={() => setDraft(reply.text)}
                      style={styles.quickReply}
                      accessibilityRole="button"
                      accessibilityLabel={`Insert ${reply.label} reply`}
                    >
                      <Text style={styles.quickReplyText}>{reply.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Write a message…"
                placeholderTextColor={theme.textMuted}
                style={styles.input}
                multiline
                maxLength={4000}
                editable={!send.isPending}
                onSubmitEditing={submit}
              />
              <Pressable
                onPress={submit}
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
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function buildThreadRows(
  messages: unknown,
  currentUserId?: number | string | null,
): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let lastDay = '';

  const entries: ThreadEntry[] = [];
  asArray<BridgeMessage>(messages).forEach((raw, index) => {
    const message = normalizeBridgeMessage(raw, currentUserId, `row-${index}`);
    if (!message) return;

    const at = parseTime(message.createdAt);
    const author = asRecord(message.author);
    entries.push({
      message,
      at,
      day: at ? localDayKey(at) : 'unknown',
      mine: isMineMessage(message, currentUserId),
      senderId:
        readText(
          author.id ??
            (message as { sender_id?: unknown }).sender_id ??
            (message as { senderId?: unknown }).senderId,
        ) || 'unknown',
      name: isMineMessage(message, currentUserId)
        ? 'You'
        : readText(author.displayName) ||
          readText(author.name) ||
          readText((message as { author_name?: unknown }).author_name) ||
          readText((message as { sender_name?: unknown }).sender_name) ||
          'Member',
    });
  });

  entries.forEach((entry, index) => {
    if (entry.day !== lastDay) {
      rows.push({
        kind: 'divider',
        id: `day-${entry.day}-${index}`,
        label: dayLabel(entry.at, entry.day),
      });
      lastDay = entry.day;
    }

    const previous = entries[index - 1];
    const next = entries[index + 1];
    const sameGroup = (other?: ThreadEntry) =>
      Boolean(
        other &&
          other.day === entry.day &&
          other.mine === entry.mine &&
          other.senderId === entry.senderId &&
          other.at > 0 &&
          entry.at > 0 &&
          Math.abs(other.at - entry.at) < 5 * 60 * 1000,
      );

    rows.push({
      kind: 'message',
      id: `message-${String(entry.message.id)}-${index}`,
      message: entry.message,
      mine: entry.mine,
      name: entry.name,
      grouped: sameGroup(previous),
      tail: !sameGroup(next),
    });
  });

  return rows;
}

function hasReadReceipt(message: BridgeMessage): boolean {
  const record = asRecord(message);
  const viewer = asRecord(record.viewerState ?? record.viewer_state ?? record.viewer);
  const values = [
    record.readAt,
    record.read_at,
    record.seenAt,
    record.seen_at,
    viewer.readAt,
    viewer.read_at,
    viewer.read,
    viewer.seen,
    viewer.isRead,
  ];
  return values.some((value) => value === true || (typeof value === 'string' && value.length > 0));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const record = asRecord(value);
  for (const key of ['rendered', 'text', 'value']) {
    if (typeof record[key] === 'string') return record[key] as string;
  }
  return '';
}

function parseTime(value?: unknown): number {
  const text = readText(value);
  if (!text) return 0;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function localDayKey(timestamp: number): string {
  if (!timestamp) return 'unknown';
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function dayLabel(timestamp: number, fallback: string): string {
  if (!timestamp) return 'Earlier';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (localDayKey(timestamp) === localDayKey(today.getTime())) return 'Today';
  if (localDayKey(timestamp) === localDayKey(yesterday.getTime())) return 'Yesterday';
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) || fallback;
}

function removePendingMessage(
  data: MessagePages | undefined,
  pendingId: string,
): MessagePages | undefined {
  if (!data) return data;
  const pages = asArray<BridgeMessagePage>(data.pages);
  return {
    ...data,
    pages: pages.map((page) => ({
      ...page,
      messages: asArray<BridgeMessage>(page.messages).filter(
        (message) => String(message?.id) !== pendingId,
      ),
    })),
  };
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

function MessageBubble({
  message,
  mine,
  name,
  grouped,
  tail,
}: {
  message: BridgeMessage;
  mine: boolean;
  name: string;
  grouped: boolean;
  tail: boolean;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const author = asRecord(message.author);
  const text =
    messageText(message) ||
    stripHtml(readText(message.contentHtml)) ||
    'Message';
  const createdAt = readText(message.createdAt);
  const time = parseTime(createdAt)
    ? new Date(createdAt).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
  const pending = Boolean((message as { pending?: boolean }).pending);
  const read = !pending && mine && hasReadReceipt(message);
  const deliveryIcon: DeliveryIcon | undefined = pending
    ? 'time-outline'
    : mine
      ? read
        ? 'checkmark-done'
        : 'checkmark'
      : undefined;
  const deliveryLabel = pending ? 'Sending…' : mine ? (read ? 'Read' : 'Sent') : undefined;
  const avatarUri = readText(author.avatarUrl) || undefined;

  return (
    <Pressable
      onLongPress={() => void Share.share({ message: text })}
      style={[
        styles.bubbleRow,
        mine ? styles.mineRow : null,
        grouped ? styles.groupedRow : null,
        tail ? styles.tailRow : null,
        pending ? styles.pendingRow : null,
      ]}
    >
      {!mine && !grouped ? <Avatar name={name} uri={avatarUri} size={28} /> : null}
      {!mine && grouped ? <View style={styles.avatarSpacer} /> : null}
      <View
        style={[
          styles.bubble,
          mine ? styles.mineBubble : styles.theirBubble,
          !mine && grouped ? styles.theirGrouped : null,
          !mine && tail ? styles.theirTail : null,
          mine && grouped ? styles.mineGrouped : null,
          mine && tail ? styles.mineTail : null,
        ]}
      >
        {!mine && !grouped ? <Text style={styles.sender}>{name}</Text> : null}
        <Text style={mine ? styles.mineText : styles.theirText}>{text}</Text>
        {tail && (deliveryIcon || time) ? (
          <View style={styles.bubbleMeta}>
            {deliveryIcon ? (
              <Ionicons
                name={deliveryIcon}
                size={12}
                color={mine ? 'rgba(255,255,255,0.82)' : theme.textMuted}
              />
            ) : null}
            {deliveryLabel ? (
              <Text style={mine ? styles.mineTime : styles.pendingText}>{deliveryLabel}</Text>
            ) : null}
            {time ? <Text style={mine ? styles.mineTime : styles.time}>{time}</Text> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    screen: { flex: 1 },
    errorWrap: { gap: spacing.sm, paddingTop: spacing.md },
    list: { flex: 1 },
    listContent: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flexGrow: 1 },
    loadOlder: { marginBottom: spacing.md },
    divider: { alignItems: 'center', marginVertical: spacing.md },
    dividerText: {
      color: theme.textMuted,
      fontSize: 11,
      fontWeight: '800',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
      overflow: 'hidden',
    },
    bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginBottom: 8 },
    groupedRow: { marginTop: -4, marginBottom: 8 },
    tailRow: { marginBottom: spacing.md },
    pendingRow: { opacity: 0.7 },
    mineRow: { justifyContent: 'flex-end' },
    avatarSpacer: { width: 28 },
    bubble: {
      maxWidth: '82%',
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
    },
    theirBubble: { backgroundColor: theme.surface, borderColor: theme.border },
    mineBubble: { backgroundColor: theme.primary, borderColor: theme.primary },
    theirGrouped: { borderTopLeftRadius: 4 },
    theirTail: { borderBottomLeftRadius: 4 },
    mineGrouped: { borderTopRightRadius: 4 },
    mineTail: { borderBottomRightRadius: 4 },
    sender: { color: theme.textMuted, fontSize: 11, marginBottom: 3 },
    theirText: { color: theme.text, fontSize: 14, lineHeight: 20 },
    mineText: { color: '#FFFFFF', fontSize: 14, lineHeight: 20 },
    bubbleMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
    time: { color: theme.textMuted, fontSize: 10 },
    mineTime: { color: 'rgba(255,255,255,0.78)', fontSize: 10 },
    pendingText: { color: theme.textMuted, fontSize: 10, fontStyle: 'italic' },
    empty: { color: theme.textMuted, textAlign: 'center', marginTop: spacing.xl },
    sendError: { marginBottom: spacing.sm, gap: 4 },
    error: { color: theme.danger, fontSize: 12 },
    reconnectText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    quickReplies: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.xs },
    quickReply: {
      borderRadius: radius.pill,
      borderColor: theme.border,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    quickReplyText: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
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
      borderRadius: radius.lg,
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
