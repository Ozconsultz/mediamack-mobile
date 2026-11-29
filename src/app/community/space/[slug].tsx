import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import {
  getSpaceTopics,
  topicReplyCount,
  type CommunityTopic,
} from '@/lib/gistwheelCommunity';
import { asArray } from '@/lib/guards';
import { spacing, useAppTheme } from '@/theme';

export default function CommunitySpaceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);
  const spaceSlug = String(slug ?? '');

  const topics = useQuery({
    queryKey: [QUERY_KEYS.gistwheelSpaceTopics, spaceSlug],
    queryFn: ({ signal }) => getSpaceTopics(spaceSlug, { perPage: 30, signal }),
    enabled: Boolean(spaceSlug),
    staleTime: 5 * 60 * 1000,
  });

  const items = asArray<CommunityTopic>(topics.data?.items);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TopicRow
            topic={item}
            onPress={() =>
              router.push({ pathname: '/community/topic/[id]', params: { id: String(item.id) } })
            }
          />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title={spaceSlug.replace(/-/g, ' ')}
              subtitle="Community discussions in this space"
              showBack
            />
            <View style={styles.hero}>
              <Ionicons name="people-outline" size={24} color={theme.community} />
              <View style={styles.heroCopy}>
                <Text style={styles.heroTitle}>Space discussions</Text>
                <Text style={styles.heroBody}>
                  Read, reply and vote without leaving the app. Website links stay available.
                </Text>
              </View>
            </View>
            <View style={styles.action}>
              <Button
                title="Start a topic here"
                onPress={() =>
                  router.push({ pathname: '/community/new', params: { space: spaceSlug } })
                }
              />
            </View>
            {topics.isPending ? <LoadingState label="Loading topics…" /> : null}
            {topics.isError ? (
              <ErrorState
                message={topics.error instanceof Error ? topics.error.message : 'Could not load topics.'}
                onRetry={() => topics.refetch()}
              />
            ) : null}
            {topics.isSuccess && items.length === 0 ? (
              <EmptyState
                title="No topics yet"
                message="Start the first topic in this space, or check back soon."
              />
            ) : null}
          </View>
        }
        refreshing={topics.isRefetching}
        onRefresh={() => topics.refetch()}
      />
    </SafeAreaView>
  );
}

function TopicRow({ topic, onPress }: { topic: CommunityTopic; onPress: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const author = topic.author?.displayName ?? topic.author?.name ?? 'Gistwheel member';

  return (
    <Card onPress={onPress} style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {topic.title || topic.content || 'Community topic'}
        </Text>
        {topic.isPinned ? <Ionicons name="pin" size={14} color={theme.primary} /> : null}
      </View>
      {topic.title && topic.content ? (
        <Text style={styles.rowBody} numberOfLines={2}>
          {topic.content}
        </Text>
      ) : null}
      <Text style={styles.rowMeta}>
        {author} · {topicReplyCount(topic)} replies
        {topic.createdAt ? ` · ${formatShortDate(topic.createdAt)}` : ''}
      </Text>
    </Card>
  );
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    hero: {
      flexDirection: 'row',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 14,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    heroCopy: { flex: 1 },
    heroTitle: { color: theme.text, fontSize: 15, fontWeight: '800' },
    heroBody: { color: theme.textMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
    action: { marginBottom: spacing.md },
    row: { marginBottom: spacing.sm },
    rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    rowTitle: { flex: 1, color: theme.text, fontSize: 15, fontWeight: '800', lineHeight: 21 },
    rowBody: { color: theme.textMuted, fontSize: 13, lineHeight: 18, marginTop: spacing.xs },
    rowMeta: { color: theme.textMuted, fontSize: 11, marginTop: spacing.sm },
  });
}
