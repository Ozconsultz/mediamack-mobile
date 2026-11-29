import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  topicVoteCount,
  voteCommunityTopic,
  type CommunityReply,
  type CommunityTopic,
} from '@/lib/gistwheelCommunity';
import { spacing, useAppTheme } from '@/theme';

export default function CommunityTopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const topicId = Number(id) || 0;
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const styles = makeStyles(theme);
  const [draft, setDraft] = useState('');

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
    mutationFn: (content: string) => replyToCommunityTopic(topicId, { content }),
    onSuccess: async () => {
      setDraft('');
      await invalidate();
    },
  });

  const voteMutation = useMutation({
    mutationFn: (value: 1 | -1) => voteCommunityTopic(topicId, value),
    onSuccess: invalidate,
  });

  const topic = topicQuery.data;
  const replies = repliesQuery.data?.items ?? [];
  const websiteUrl = useMemo(() => safeWebUrl(topic?.link ?? ''), [topic?.link]);

  const submitReply = () => {
    const content = draft.trim();
    if (!content) return;
    replyMutation.mutate(content, {
      onError: (error) =>
        Alert.alert('Reply failed', error instanceof Error ? error.message : 'Please try again.'),
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={replies}
        keyExtractor={(item, index) => `reply-${item.id}-${index}`}
        renderItem={({ item }) => <ReplyRow reply={item} />}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader title="Discussion" subtitle="Native topic view" showBack />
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
            {topic ? <TopicCard topic={topic} /> : null}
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
            <Text style={styles.composerLabel}>{user ? 'Join the discussion' : 'Sign in to reply'}</Text>
            <TextInput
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
              <Button
                title={replyMutation.isPending ? 'Posting…' : 'Post reply'}
                loading={replyMutation.isPending}
                disabled={!user || !draft.trim() || replyMutation.isPending}
                onPress={submitReply}
              />
              <Button
                title={voteMutation.isPending ? 'Voting…' : 'Upvote'}
                variant="secondary"
                disabled={!user || voteMutation.isPending}
                onPress={() =>
                  voteMutation.mutate(1, {
                    onError: (error) =>
                      Alert.alert(
                        'Vote failed',
                        error instanceof Error ? error.message : 'Please try again.',
                      ),
                  })
                }
              />
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

function TopicCard({ topic }: { topic: CommunityTopic }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const author = topic.author?.displayName ?? topic.author?.name ?? 'Gistwheel member';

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
        <Ionicons name="arrow-up-outline" size={15} color={theme.textMuted} />
        <Text style={styles.meta}>{topicVoteCount(topic)} votes</Text>
        <Ionicons name="chatbubble-outline" size={15} color={theme.textMuted} />
        <Text style={styles.meta}>{topicReplyCount(topic)} replies</Text>
      </View>
    </Card>
  );
}

function ReplyRow({ reply }: { reply: CommunityReply }) {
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
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '800' },
    sectionMeta: { color: theme.textMuted, fontSize: 11 },
    composer: { marginBottom: spacing.lg },
    composerLabel: { color: theme.text, fontSize: 14, fontWeight: '800', marginBottom: spacing.sm },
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
    composerActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  });
}
