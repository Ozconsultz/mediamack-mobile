import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AiAssistButton } from '@/components/AiAssistButton';
import { AppHeader } from '@/components/AppHeader';
import { ArticleHtml } from '@/components/ArticleHtml';
import { Avatar } from '@/components/Avatar';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import {
  getCommunityTopic,
  getTopicReplies,
  replyToCommunityTopic,
  topicReplyCount,
  topicViewerVote,
  topicVoteCount,
  unvoteCommunityTopic,
  voteCommunityTopic,
  type CommunityReply,
  type CommunityTopic,
} from '@/lib/gistwheelCommunity';
import { asArray, asText } from '@/lib/guards';
import { clearDraft, getDraft, saveDraft } from '@/lib/storage';
import { radius, spacing, useAppTheme } from '@/theme';

type ReplyTarget = { id: number; name: string };

const QUICK_REPLIES = [
  { label: 'Agree', text: 'I agree — this has been useful in my experience.' },
  { label: 'Question', text: 'Could you share a little more detail about…' },
  { label: 'Experience', text: 'In my experience, the key thing to watch for is…' },
] as const;

export default function CommunityTopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const topicId = Number(id) || 0;
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const styles = makeStyles(theme);
  const draftKey = `topic-reply:${topicId}`;
  const [draft, setDraft] = useState('');
  const draftHydrated = useRef(false);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const composerRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    draftHydrated.current = false;
    setDraft(getDraft(draftKey));
    draftHydrated.current = true;
  }, [draftKey]);

  useEffect(() => {
    if (draftHydrated.current) saveDraft(draftKey, draft);
  }, [draft, draftKey]);

  const topicQuery = useQuery({
    queryKey: [QUERY_KEYS.gistwheelTopic, topicId],
    queryFn: ({ signal }) => getCommunityTopic(topicId, signal),
    enabled: topicId > 0,
    staleTime: 60 * 1000,
  });

  const repliesQuery = useQuery({
    queryKey: [QUERY_KEYS.gistwheelTopicReplies, topicId],
    queryFn: ({ signal }) => getTopicReplies(topicId, { sort: 'oldest', signal }),
    enabled: topicId > 0,
    staleTime: 60 * 1000,
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.gistwheelTopic, topicId] }),
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.gistwheelTopicReplies, topicId] }),
    ]);
  };

  const replyMutation = useMutation({
    mutationFn: ({ content, parentId }: { content: string; parentId?: number }) =>
      replyToCommunityTopic(topicId, { content, parentId }),
    onSuccess: async () => {
      clearDraft(draftKey);
      setDraft('');
      setReplyTarget(null);
      await invalidate();
    },
  });

  const topicKey = [QUERY_KEYS.gistwheelTopic, topicId] as const;
  const voteMutation = useMutation({
    mutationFn: (value: 1 | -1) => {
      const current = topicViewerVote(topicQuery.data ?? { id: topicId });
      // Upstream toggles off when the same value is recast; use the explicit
      // DELETE contract so the app never guesses the upstream toggle behaviour.
      return current === value
        ? unvoteCommunityTopic(topicId)
        : voteCommunityTopic(topicId, value);
    },
    onMutate: async (value) => {
      await queryClient.cancelQueries({ queryKey: topicKey });
      const previous = queryClient.getQueryData<CommunityTopic>(topicKey);
      if (previous) {
        const current = topicViewerVote(previous);
        const votes = topicVoteCount(previous) + (current === value ? -value : value);
        queryClient.setQueryData<CommunityTopic>(topicKey, {
          ...previous,
          counts: { ...(previous.counts ?? {}), votes },
          viewerState: {
            ...(previous.viewerState ?? {}),
            viewerVote: current === value ? 0 : value,
          },
        });
      }
      return { previous };
    },
    onError: (error, _value, context) => {
      if (context?.previous) queryClient.setQueryData(topicKey, context.previous);
      Alert.alert('Vote failed', error instanceof Error ? error.message : 'Please try again.');
    },
    onSuccess: invalidate,
  });

  const topic = topicQuery.data;
  const replies = asArray<CommunityReply>(repliesQuery.data?.items);
  const websiteUrl = useMemo(() => safeWebUrl(topic?.link ?? ''), [topic?.link]);

  const submitReply = () => {
    const content = draft.trim();
    if (!content) return;
    replyMutation.mutate(
      { content, parentId: replyTarget?.id },
      {
        onError: (error) =>
          Alert.alert('Reply failed', error instanceof Error ? error.message : 'Please try again.'),
      },
    );
  };

  const beginReply = (reply: CommunityReply) => {
    const name = reply.author?.displayName ?? reply.author?.name ?? 'member';
    setReplyTarget({ id: reply.id, name });
    composerRef.current?.focus();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={replies}
        keyExtractor={(item, index) => `reply-${item.id}-${index}`}
        renderItem={({ item }) => <ReplyRow reply={item} onReply={() => beginReply(item)} />}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Discussion"
              subtitle="Native topic view"
              showBack
              actions={
                websiteUrl ? (
                  <Pressable
                    onPress={() =>
                      void Share.share({ message: `Join this discussion: ${websiteUrl}`, url: websiteUrl })
                    }
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Share discussion"
                  >
                    <Ionicons name="share-outline" size={21} color={theme.text} />
                  </Pressable>
                ) : undefined
              }
            />
            {topicQuery.isPending ? <LoadingState label="Loading topic…" /> : null}
            {topicQuery.isError ? (
              <ErrorState
                message={
                  topicQuery.error instanceof Error
                    ? topicQuery.error.message
                    : 'Could not load this topic.'
                }
                onRetry={() => topicQuery.refetch()}
              />
            ) : null}
            {topic ? (
              <TopicCard
                topic={topic}
                disabled={!user || voteMutation.isPending}
                onVote={(value) => voteMutation.mutate(value)}
              />
            ) : null}
            {websiteUrl ? (
              <Button
                title="Open topic on website"
                variant="secondary"
                onPress={() => void openExternalUrl(websiteUrl)}
              />
            ) : null}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Replies</Text>
              <Text style={styles.sectionMeta}>{topicReplyCount(topic ?? { id: topicId })}</Text>
            </View>
            {repliesQuery.isPending ? <LoadingState label="Loading replies…" /> : null}
            {repliesQuery.isError ? (
              <ErrorState
                message={repliesQuery.error instanceof Error ? repliesQuery.error.message : 'Could not load replies.'}
                onRetry={() => repliesQuery.refetch()}
              />
            ) : null}
            {repliesQuery.isSuccess && replies.length === 0 ? (
              <EmptyState title="No replies yet" message="Be the first to join this discussion." />
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={styles.composer}>
            <Text style={styles.composerLabel}>
              {!user ? 'Sign in to reply' : replyTarget ? `Replying to ${replyTarget.name}` : 'Join the discussion'}
            </Text>
            {replyTarget ? (
              <Button
                title="Cancel reply"
                variant="secondary"
                onPress={() => setReplyTarget(null)}
              />
            ) : null}
            <View style={styles.quickReplies}>
              {QUICK_REPLIES.map((reply) => (
                <Pressable
                  key={reply.label}
                  onPress={() =>
                    setDraft((current) =>
                      current.trim() ? `${current.trim()} ${reply.text}` : reply.text,
                    )
                  }
                  style={styles.quickReply}
                  accessibilityRole="button"
                  accessibilityLabel={`Insert ${reply.label} reply`}
                >
                  <Text style={styles.quickReplyText}>{reply.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              ref={composerRef}
              value={draft}
              onChangeText={setDraft}
              multiline
              textAlignVertical="top"
              placeholder="Write a thoughtful reply…"
              placeholderTextColor={theme.textMuted}
              style={styles.input}
              editable={Boolean(user) && !replyMutation.isPending}
            />
            <View style={styles.composerActions}>
              <AiAssistButton
                kind="reply"
                context={asText(topicQuery.data?.title)}
                current={draft}
                append
                disabled={!user || replyMutation.isPending}
                onGenerated={setDraft}
              />
              <Button
                title={replyMutation.isPending ? 'Posting…' : 'Post reply'}
                loading={replyMutation.isPending}
                disabled={!user || !draft.trim() || replyMutation.isPending}
                onPress={submitReply}
              />
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

function TopicCard({
  topic,
  disabled,
  onVote,
}: {
  topic: CommunityTopic;
  disabled?: boolean;
  onVote: (value: 1 | -1) => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const author = topic.author?.displayName ?? topic.author?.name ?? 'Community member';
  const viewerVote = topicViewerVote(topic);

  return (
    <Card style={styles.topicCard}>
      <Text style={styles.topicTitle}>{topic.title || 'Community topic'}</Text>
      <View style={styles.authorRow}>
        <Avatar name={author} uri={topic.author?.avatarUrl} size={30} />
        <View style={styles.authorCopy}>
          <Text style={styles.author} numberOfLines={1}>
            {author}
          </Text>
          <Text style={styles.meta}>
            {topic.createdAt ? formatDate(topic.createdAt) : 'Recently'}
            {topic.space?.name ? ` · ${topic.space.name}` : ''}
          </Text>
        </View>
      </View>
      {topic.contentHtml ? (
        <ArticleHtml html={topic.contentHtml} fallbackUrl={safeWebUrl(topic.link)} />
      ) : topic.content ? (
        <Text style={styles.body}>{topic.content}</Text>
      ) : null}
      <View style={styles.stats}>
        <VoteButton
          label="Upvote"
          icon="arrow-up"
          active={viewerVote === 1}
          disabled={disabled}
          onPress={() => onVote(1)}
        />
        <Text style={styles.voteCount}>{topicVoteCount(topic)}</Text>
        <VoteButton
          label="Downvote"
          icon="arrow-down"
          active={viewerVote === -1}
          disabled={disabled}
          onPress={() => onVote(-1)}
        />
        <Ionicons name="chatbubble-outline" size={15} color={theme.textMuted} />
        <Text style={styles.meta}>{topicReplyCount(topic)} replies</Text>
      </View>
    </Card>
  );
}

function VoteButton({
  label,
  icon,
  active,
  disabled,
  onPress,
}: {
  label: string;
  icon: 'arrow-up' | 'arrow-down';
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ opacity: disabled || pressed ? 0.5 : 1, padding: 4 })}
    >
      <Ionicons
        name={active ? icon : `${icon}-outline` as 'arrow-up-outline' | 'arrow-down-outline'}
        size={17}
        color={active ? theme.primary : theme.textMuted}
      />
    </Pressable>
  );
}

function ReplyRow({ reply, onReply }: { reply: CommunityReply; onReply: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const author = reply.author?.displayName ?? reply.author?.name ?? 'Gistwheel member';

  return (
    <Card style={styles.replyCard}>
      <View style={styles.authorRow}>
        <Avatar name={author} uri={reply.author?.avatarUrl} size={30} />
        <View style={styles.authorCopy}>
          <Text style={styles.author} numberOfLines={1}>
            {author}
          </Text>
          <Text style={styles.meta}>{reply.createdAt ? formatDate(reply.createdAt) : 'Recently'}</Text>
        </View>
        <Pressable onPress={onReply} accessibilityRole="button" accessibilityLabel="Reply to this comment">
          <Text style={styles.replyAction}>Reply</Text>
        </Pressable>
      </View>
      {reply.contentHtml ? (
        <ArticleHtml html={reply.contentHtml} fallbackUrl={safeWebUrl(reply.link)} />
      ) : reply.content ? (
        <Text style={styles.body}>{reply.content}</Text>
      ) : null}
    </Card>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
    topicCard: { marginBottom: spacing.sm },
    replyCard: { marginBottom: spacing.sm, backgroundColor: theme.surfaceAlt },
    topicTitle: { color: theme.text, fontSize: 19, fontWeight: '800', lineHeight: 25 },
    authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
    authorCopy: { flex: 1 },
    author: { color: theme.text, fontSize: 13, fontWeight: '700' },
    meta: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    body: { color: theme.text, fontSize: 14, lineHeight: 20, marginTop: spacing.md },
    stats: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.md },
    voteCount: { color: theme.text, fontSize: 13, fontWeight: '800', minWidth: 28, textAlign: 'center' },
    replyAction: { color: theme.primary, fontSize: 12, fontWeight: '800', paddingHorizontal: 4 },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '800' },
    sectionMeta: { color: theme.textMuted, fontSize: 11 },
    composer: { marginBottom: spacing.lg, gap: spacing.sm },
    composerLabel: { color: theme.text, fontSize: 14, fontWeight: '800' },
    quickReplies: { flexDirection: 'row', gap: spacing.xs },
    quickReply: {
      borderRadius: radius.pill,
      borderColor: theme.border,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    quickReplyText: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      color: theme.text,
      padding: spacing.md,
      fontSize: 14,
      minHeight: 88,
    },
    composerActions: { flexDirection: 'row', gap: spacing.sm },
  });
}
