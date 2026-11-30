import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import {
  createBridgeConversation,
  ensureBridgeToken,
  friendlyBridgeError,
  searchBridgeMembers,
  sendBridgeMessage,
  type BridgeDirectoryMember,
} from '@/lib/bridge';
import { spacing, useAppTheme } from '@/theme';

type BridgeState = 'checking' | 'ready' | 'error';

export default function NewMessageScreen() {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const { capabilities } = useServer();
  const stylesSafe = styles;

  const [bridgeState, setBridgeState] = useState<BridgeState>('checking');
  const [term, setTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [selected, setSelected] = useState<BridgeDirectoryMember | null>(null);
  const [firstMessage, setFirstMessage] = useState('');

  useEffect(() => {
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      () => setDebouncedTerm(term.trim()),
      300,
    );
    return () => clearTimeout(timer);
  }, [term]);

  useEffect(() => {
    setSelected(null);
  }, [debouncedTerm]);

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
  }, [auth.user?.id]);

  const search = useQuery({
    queryKey: ['bridge-member-search', debouncedTerm],
    queryFn: ({ signal }) => searchBridgeMembers({ query: debouncedTerm, signal }),
    enabled:
      bridgeState === 'ready' &&
      capabilities.memberSearch &&
      Boolean(auth.user) &&
      debouncedTerm.length >= 2,
    staleTime: 60 * 1000,
    retry: 1,
  });

  const start = useMutation({
    mutationFn: async (member: BridgeDirectoryMember) => {
      // Create the thread first, then send the first message as a separate
      // step. Older combined endpoints can fail after the thread exists and
      // falsely report that the whole conversation was not created.
      const id = await createBridgeConversation({ recipientId: member.id ?? '' });
      const content = firstMessage.trim();
      if (!content) return { id, firstMessageFailed: false, detail: undefined };
      try {
        await sendBridgeMessage({ conversationId: id, content });
        return { id, firstMessageFailed: false, detail: undefined };
      } catch (error) {
        return {
          id,
          firstMessageFailed: true,
          detail: friendlyBridgeError(error, 'The first message could not be sent.'),
        };
      }
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['bridge-threads'] });
      router.replace(`/messages/${result.id}`);
      if (result.firstMessageFailed) {
        Alert.alert(
          'Chat opened',
          `The conversation was created, but your first message was not sent. You can retry it inside the chat. ${result.detail ?? ''}`.trim(),
        );
      }
    },
    onError: (error) => {
      Alert.alert(
        'Could not start chat',
        friendlyBridgeError(error, 'The conversation could not be created. Please try again.'),
      );
    },
  });

  const refreshBridgeSession = (
    auth as unknown as { refreshBridgeSession?: () => Promise<unknown> | void }
  ).refreshBridgeSession;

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

  const results = search.data ?? [];
  const disabledByServer = !capabilities.memberSearch;

  return (
    <SafeAreaView style={stylesSafe.safe} edges={['top']}>
      <ScrollView contentContainerStyle={stylesSafe.content} keyboardShouldPersistTaps="handled">
        <AppHeader
          title="New message"
          subtitle="Message members across Mediamack and Gistwheel"
          showBack
        />

        {disabledByServer ? (
          <EmptyState
            title="Member search is not enabled yet"
            message="Ask the site administrator to enable the cross-site directory on the private bridge. Existing conversations still work."
          />
        ) : (
          <>
            <View style={stylesSafe.searchRow}>
              <Ionicons name="search-outline" size={17} color={theme.textMuted} />
              <TextInput
                value={term}
                onChangeText={setTerm}
                placeholder="Search community members"
                placeholderTextColor={theme.textMuted}
                style={stylesSafe.searchInput}
                autoCorrect={false}
                autoCapitalize="none"
              />
              {term ? (
                <Pressable
                  onPress={() => setTerm('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Ionicons name="close-circle" size={18} color={theme.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <Text style={stylesSafe.privacy}>
              Only public display names are shown. Email addresses and private profile details are
              never shared with other members.
            </Text>

            {selected ? (
              <View style={stylesSafe.composerCard}>
                <Text style={stylesSafe.composerTitle}>Start chat with {selected.displayName}</Text>
                <TextInput
                  value={firstMessage}
                  onChangeText={setFirstMessage}
                  placeholder="Say hello…"
                  placeholderTextColor={theme.textMuted}
                  style={stylesSafe.input}
                  multiline
                  maxLength={4000}
                />
                <View style={stylesSafe.composerActions}>
                  <Button title="Cancel" variant="ghost" onPress={() => setSelected(null)} />
                  <Button
                    title={start.isPending ? 'Starting…' : 'Start chat'}
                    loading={start.isPending}
                    disabled={start.isPending}
                    onPress={() => {
      if (!selected.id) {
        Alert.alert('Member unavailable', 'This member cannot receive messages right now.');
        return;
      }
      void start.mutate(selected);
    }}
                  />
                </View>
              </View>
            ) : null}

            {bridgeState === 'error' ? (
              <View style={stylesSafe.errorWrap}>
                <ErrorState
                  message={friendlyBridgeError(
                    undefined,
                    'The community connection could not be established.',
                  )}
                />
                <Button title="Reconnect" variant="secondary" onPress={() => void reconnect()} />
              </View>
            ) : debouncedTerm.length < 2 ? (
              <EmptyState
                title="Find a member"
                message="Type at least two characters to search public member names on both sites."
              />
            ) : search.isPending ? (
              <LoadingState label="Searching members…" />
            ) : search.isError ? (
              <View style={stylesSafe.errorWrap}>
                <ErrorState
                  message={friendlyBridgeError(search.error, 'Member search is unavailable right now.')}
                />
                <Button title="Try again" variant="secondary" onPress={() => void search.refetch()} />
              </View>
            ) : results.length === 0 ? (
              <EmptyState title="No members found" message={`No public members match “${debouncedTerm}”.`} />
            ) : (
              results.map((member) => (
                <Pressable
                  key={String(member.id ?? member.displayName)}
                  onPress={() => setSelected(member)}
                  style={({ pressed }) => [
                    stylesSafe.memberRow,
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Avatar name={member.displayName || 'Member'} uri={member.avatarUrl} size={42} />
                  <View style={stylesSafe.memberBody}>
                    <Text style={stylesSafe.memberName}>{member.displayName || 'Member'}</Text>
                    {member.source ? (
                      <Text style={stylesSafe.memberSource}>{member.source}</Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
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
    },
    searchInput: { flex: 1, color: theme.text, fontSize: 14, paddingVertical: spacing.sm },
    privacy: { color: theme.textMuted, fontSize: 11, lineHeight: 16, marginTop: spacing.sm },
    composerCard: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      padding: spacing.md,
      marginTop: spacing.md,
    },
    composerTitle: { color: theme.text, fontSize: 14, fontWeight: '800', marginBottom: spacing.sm },
    input: {
      minHeight: 76,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      backgroundColor: theme.background,
      color: theme.text,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
    },
    composerActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    errorWrap: { gap: spacing.sm, paddingTop: spacing.md },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      padding: spacing.md,
      marginTop: spacing.sm,
    },
    memberBody: { flex: 1 },
    memberName: { color: theme.text, fontSize: 14, fontWeight: '800' },
    memberSource: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  });
}
