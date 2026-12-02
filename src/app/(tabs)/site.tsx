import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { asArray } from '@/lib/guards';
import { resolveGistwheelArticleRoute } from '@/lib/gistwheelArticles';
import {
  GISTWHEEL_SITE_URL,
  getGistwheelFeed,
  type GistwheelFeedItem,
} from '@/lib/gistwheelFeed';
import { resolveCommunityTopic } from '@/lib/gistwheelCommunity';
import { stripHtml } from '@/lib/html';
import { radius, spacing, useAppTheme } from '@/theme';

export default function GistwheelScreen() {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const { user } = useAuth();

  const feed = useInfiniteQuery({
    queryKey: [QUERY_KEYS.gistwheelFeed],
    queryFn: ({ pageParam, signal }) =>
      getGistwheelFeed({
        cursor: (pageParam as string | undefined) ?? undefined,
        perPage: 12,
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.nextCursor,
  });

  const items = asArray<{ items?: GistwheelFeedItem[] }>(feed.data?.pages).flatMap((page) =>
    asArray<GistwheelFeedItem>(page?.items),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => <FeedCard item={item} />}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Gistwheel"
              subtitle="Live community conversations"
              actions={
                <Pressable
                  onPress={() => void openExternalUrl(GISTWHEEL_SITE_URL)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Open full Gistwheel website"
                >
                  <Ionicons name="open-outline" size={21} color={theme.text} />
                </Pressable>
              }
            />

            <View style={styles.hero}>
              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>COMMUNITY FEED</Text>
                <Text style={styles.heroTitle}>Join the conversation.</Text>
                <Text style={styles.heroSubtitle}>
                  Fresh discussions from gistwheel.com, shown natively in the app.
                </Text>
              </View>
              <View style={styles.heroArt}>
                <Ionicons name="people-outline" size={30} color="#FFFFFF" />
              </View>
            </View>

            <View style={styles.actionRow}>
              <View style={styles.actionButton}>
                <Button title="Start a topic" onPress={() => router.push('/community/new')} />
              </View>
              <View style={styles.actionButton}>
                <Button
                  title="Community spaces"
                  variant="secondary"
                  onPress={() => router.push('/community/spaces')}
                />
              </View>
            </View>

            <Pressable
              onPress={() =>
                router.push(user ? '/messages/new' : '/login?next=/messages%2Fnew')
              }
              accessibilityRole="button"
              accessibilityLabel="Chat with a community member. Find someone and start a private conversation."
              style={({ pressed }) => [styles.memberChatCard, pressed ? { opacity: 0.88 } : null]}
              android_ripple={{ color: 'rgba(23,107,199,0.08)' }}
            >
              <View style={styles.memberChatIcon}>
                <Ionicons name="chatbubbles-outline" size={21} color="#FFFFFF" />
              </View>
              <View style={styles.memberChatCopy}>
                <Text style={styles.memberChatTitle}>Chat with a member</Text>
                <Text style={styles.memberChatSubtitle}>
                  Find someone and start a private conversation.
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={theme.community} />
            </Pressable>

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionEyebrow}>COMMUNITY</Text>
                <Text style={styles.sectionTitle}>Discussions</Text>
              </View>
            </View>

            {feed.isPending ? <LoadingState label="Loading Gistwheel discussions…" /> : null}
            {feed.isError ? (
              <ErrorState
                message={feed.error instanceof Error ? feed.error.message : 'Could not load the community feed.'}
                onRetry={() => feed.refetch()}
              />
            ) : null}
            {feed.isSuccess && items.length === 0 ? (
              <EmptyState
                title="No discussions yet"
                message="Check back soon for new community posts."
              />
            ) : null}
          </View>
        }
        ListFooterComponent={
          feed.hasNextPage ? (
            <View style={styles.footer}>
              <Button
                title={feed.isFetchingNextPage ? 'Loading…' : 'Load more discussions'}
                variant="secondary"
                loading={feed.isFetchingNextPage}
                onPress={() => feed.fetchNextPage()}
              />
            </View>
          ) : undefined
        }
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => feed.refetch()}
      />
    </SafeAreaView>
  );
}

function FeedCard({ item }: { item: GistwheelFeedItem }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const router = useRouter();

  const meta = item.link_meta ?? {};
  const authorName = item.author?.display_name?.trim() || 'Gistwheel member';
  const title = meta.title?.trim() || 'Community discussion';
  const body = stripHtml(item.content_html || item.content || '');
  const description = meta.description ? stripHtml(meta.description) : '';
  const imageUrl = resolveImage(meta.image) ?? resolveImage(meta.thumbnail);
  const url = meta.url || item.link_url;
  const safeUrl = url ? safeWebUrl(url) : undefined;

  // Raw link_meta.post_id values are often community IDs, not WP post IDs.
  // Resolve (and cache) against WP REST before offering the native reader.
  const routeQuery = useQuery({
    queryKey: [
      'gistwheel-article-route',
      item.id,
      meta.post_id ?? null,
      meta.wp_post_id ?? null,
      meta.slug ?? null,
      meta.url ?? null,
      item.link_url ?? null,
    ],
    queryFn: ({ signal }) =>
      resolveGistwheelArticleRoute(
        {
          postId: meta.post_id,
          wpPostId: meta.wp_post_id,
          slug: meta.slug ?? item.slug,
          url: meta.url,
          linkUrl: item.link_url,
        },
        signal,
      ),
    enabled: Boolean(meta.post_id || meta.wp_post_id || meta.slug || meta.url || item.link_url),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const articleId = routeQuery.data?.id;

  // WP articles win first. Validated Jetonomy topics open natively; anything
  // else keeps the existing external browser fallback.
  const topicQuery = useQuery({
    queryKey: [
      'gistwheel-topic-route',
      item.id,
      meta.post_id ?? null,
      meta.wp_post_id ?? null,
      meta.slug ?? null,
      meta.url ?? null,
      item.link_url ?? null,
    ],
    queryFn: ({ signal }) =>
      resolveCommunityTopic(
        {
          url: meta.url || item.link_url,
          postId: meta.post_id ?? meta.wp_post_id ?? undefined,
          slug: meta.slug ?? item.slug,
        },
        signal,
      ),
    enabled: Boolean(meta.url || item.link_url || meta.post_id || meta.wp_post_id),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const topicId =
    topicQuery.data?.canOpenNative !== false ? topicQuery.data?.topicId : undefined;

  const pinned = Boolean(item.is_pinned || item.is_announcement);
  const typeLabel = item.type
    ? item.type.charAt(0).toUpperCase() + item.type.slice(1)
    : 'Discussion';
  const actionLabel = articleId
    ? 'Read article'
    : topicId
      ? 'Open topic'
      : safeUrl
        ? 'Open discussion'
        : 'Unavailable';

  const open = () => {
    if (articleId) {
      router.push({
        pathname: '/gistwheel/article/[id]',
        params: { id: String(articleId) },
      });
      return;
    }
    if (topicId) {
      router.push({ pathname: '/community/topic/[id]', params: { id: String(topicId) } });
      return;
    }
    if (safeUrl) void openExternalUrl(safeUrl);
  };

  return (
    <View style={styles.cardWrap}>
      <Pressable
        onPress={open}
        disabled={!articleId && !topicId && !safeUrl}
        style={({ pressed }) => [styles.card, pressed ? { opacity: 0.92 } : null]}
        android_ripple={{ color: theme.surfaceAlt }}
        accessibilityRole="button"
      >
        <View style={styles.cardTop}>
          <Avatar name={authorName} uri={item.author?.avatar_url} size={36} />
          <View style={styles.authorBlock}>
            <Text style={styles.author} numberOfLines={1}>
              {authorName}
            </Text>
            <Text style={styles.time} numberOfLines={1}>
              {relativeTime(item.created_at_gmt || item.created_at)} Â· {typeLabel}
            </Text>
          </View>
          {pinned ? <Ionicons name="pin" size={15} color={theme.primary} /> : null}
        </View>

        {body ? (
          <Text style={styles.body} numberOfLines={3}>
            {body}
          </Text>
        ) : null}

        <View style={styles.linkCard}>
          {imageUrl ? (
            <Image source={imageUrl} style={styles.linkImage} contentFit="cover" transition={180} />
          ) : null}
          <View style={styles.linkBody}>
            <Text style={styles.linkTitle} numberOfLines={2}>
              {title}
            </Text>
            {description ? (
              <Text style={styles.description} numberOfLines={2}>
                {description}
              </Text>
            ) : null}
            <View style={styles.linkFooter}>
              <Text style={styles.linkAction}>{actionLabel}</Text>
              <Ionicons name="arrow-forward" size={15} color={theme.community} />
            </View>
          </View>
        </View>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <Ionicons name="heart-outline" size={16} color={theme.textMuted} />
            <Text style={styles.statText}>{formatCount(item.reaction_count)}</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="chatbubble-outline" size={16} color={theme.textMuted} />
            <Text style={styles.statText}>{formatCount(item.comment_count)}</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="share-outline" size={16} color={theme.textMuted} />
            <Text style={styles.statText}>{formatCount(item.share_count)}</Text>
          </View>
          <View style={styles.spaceType}>
            <Text style={styles.spaceTypeText}>{item.space_type || 'Open'}</Text>
          </View>
        </View>
      </Pressable>
      {safeUrl ? (
        <Pressable
          onPress={() => void openExternalUrl(safeUrl)}
          style={styles.externalRow}
          accessibilityRole="link"
          accessibilityLabel={`Open ${title} on the website`}
        >
          <Ionicons name="open-outline" size={14} color={theme.primary} />
          <Text style={styles.externalText}>Open on website</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function resolveImage(value?: string): string | undefined {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  return `${GISTWHEEL_SITE_URL}${value.startsWith('/') ? '' : '/'}${value}`;
}

function relativeTime(value?: string): string {
  if (!value) return 'recently';
  const source = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(source);
  if (Number.isNaN(date.getTime())) return 'recently';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatCount(value?: number): string {
  const count = Number(value ?? 0);
  if (count >= 1000) return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`;
  return String(count);
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.community,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
    },
    heroCopy: { flex: 1, paddingRight: spacing.md },
    heroEyebrow: { color: '#FFD6CC', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
    heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', lineHeight: 27, marginTop: spacing.xs },
    heroSubtitle: { color: '#DCEEFF', fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
    heroArt: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
    actionButton: { flex: 1 },
    memberChatCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.md,
      marginTop: -spacing.md,
      marginBottom: spacing.lg,
      overflow: 'hidden',
    },
    memberChatIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      backgroundColor: theme.community,
      alignItems: 'center',
      justifyContent: 'center',
    },
    memberChatCopy: { flex: 1 },
    memberChatTitle: { color: theme.text, fontSize: 13, fontWeight: '800' },
    memberChatSubtitle: { color: theme.textMuted, fontSize: 11, lineHeight: 16, marginTop: 3 },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    sectionEyebrow: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800', marginTop: 2 },
    cardWrap: { marginBottom: spacing.md },
    card: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      padding: spacing.md,
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    authorBlock: { flex: 1 },
    author: { color: theme.text, fontSize: 14, fontWeight: '700' },
    time: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    body: { color: theme.text, fontSize: 14, lineHeight: 20, marginTop: spacing.md },
    linkCard: {
      marginTop: spacing.md,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: theme.background,
    },
    linkImage: { width: '100%', height: 150, backgroundColor: theme.surfaceAlt },
    linkBody: { padding: spacing.md },
    linkTitle: { color: theme.text, fontSize: 15, fontWeight: '800', lineHeight: 21 },
    description: { color: theme.textMuted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
    linkFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: spacing.sm,
    },
    linkAction: { color: theme.community, fontSize: 12, fontWeight: '800' },
    externalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.xs,
    },
    externalText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    stats: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      marginTop: spacing.md,
    },
    stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    statText: { color: theme.textMuted, fontSize: 12 },
    spaceType: {
      marginLeft: 'auto',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    spaceTypeText: { color: theme.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
    footer: { marginTop: spacing.sm, marginBottom: spacing.md },
  });
}
