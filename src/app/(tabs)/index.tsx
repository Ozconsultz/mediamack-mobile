import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AdSlot } from '@/components/AdSlot';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { EditorialReviewCard } from '@/components/EditorialReviewCard';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useServer } from '@/context/ServerContext';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import {
  getAppReviewFeed,
  getCommunityLeaders,
  getFallbackReviewFeed,
} from '@/lib/gistwheel';
import { getGistwheelFeed, type GistwheelFeedItem } from '@/lib/gistwheelFeed';
import { resolveCommunityTopic } from '@/lib/gistwheelCommunity';
import { resolveGistwheelArticleRoute } from '@/lib/gistwheelArticles';
import { asArray } from '@/lib/guards';
import { stripHtml } from '@/lib/html';
import type {
  AppReviewFeedItem,
  CommunityLeader,
  HomeSchemaCategory,
  EditorialReviewItem,
  RequesterLeader,
  ReviewerLeader,
} from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';

type HomeFeedRow =
  | { kind: 'editorial'; id: string; item: EditorialReviewItem }
  | { kind: 'community'; id: string; item: Extract<AppReviewFeedItem, { kind: 'community' }> };

export default function HomeScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);
  const { capabilities } = useServer();
  const [schema, setSchema] = useState<string | undefined>();

  const schemaCategories = useMemo(
    () =>
      asArray<HomeSchemaCategory>(
        capabilities.config?.schemaCategories ?? capabilities.config?.schemaCards,
      ),
    [capabilities.config?.schemaCategories, capabilities.config?.schemaCards],
  );

  const reviewsCategoryId = useMemo(() => {
    const categories = capabilities.config?.categories ?? [];
    const match = categories.find(
      (category) =>
        category.slug === 'reviews' || (category.name ?? '').trim().toLowerCase() === 'reviews',
    );
    return Number(match?.id ?? 463) || 463;
  }, [capabilities.config?.categories]);

  const reviews = useInfiniteQuery({
    queryKey: [QUERY_KEYS.reviewFeed, 'home', schema ?? 'all'],
    queryFn: async ({ pageParam, signal }) => {
      const page = Number(pageParam ?? 1);
      try {
        return await getAppReviewFeed(page, 10, signal, schema);
      } catch {
        return getFallbackReviewFeed({ categoryId: reviewsCategoryId, page, perPage: 10, signal });
      }
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last && last.page < last.totalPages ? last.page + 1 : undefined,
  });

  const leaders = useQuery({
    queryKey: [QUERY_KEYS.communityLeaders],
    queryFn: ({ signal }) => getCommunityLeaders(signal),
    staleTime: 60 * 60 * 1000,
  });

  const communityActivity = useQuery({
    queryKey: [QUERY_KEYS.gistwheelFeed, 'home'],
    queryFn: ({ signal }) => getGistwheelFeed({ perPage: 5, signal }),
    staleTime: 10 * 60 * 1000,
  });

  const activityItems = useMemo(
    () => asArray<GistwheelFeedItem>(communityActivity.data?.items),
    [communityActivity.data],
  );

  useFocusEffect(
    useCallback(() => {
      void reviews.refetch();
    }, [reviews.refetch]),
  );

  const feedItems = useMemo(
    () =>
      asArray<{ items?: unknown[] }>(reviews.data?.pages).flatMap((page) =>
        asArray<unknown>(page?.items),
      ),
    [reviews.data],
  );
  const rows = useMemo<HomeFeedRow[]>(
    () =>
      feedItems
        .filter((item): item is AppReviewFeedItem => Boolean(item))
        .flatMap((item): HomeFeedRow[] =>
          item.kind === 'editorial'
            ? [{ kind: 'editorial', id: `editorial-${item.id}`, item }]
            : [{ kind: 'community', id: `review-${item.id}`, item }],
        ),
    [feedItems],
  );

  const openEditorial = (item: EditorialReviewItem) => {
    if (item.slug) {
      router.push({ pathname: '/post/[slug]', params: { slug: item.slug } });
      return;
    }
    if (item.permalink) void openExternalUrl(item.permalink);
  };

  const openLeader = (leader: CommunityLeader) => {
    const url = safeWebUrl(leader.url);
    if (url) void openExternalUrl(url);
  };

  const reviewerLeaders = asArray<ReviewerLeader>(leaders.data?.reviewers);
  const requesterLeaders = asArray<RequesterLeader>(leaders.data?.requesters);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) =>
          item.kind === 'editorial' ? (
            <EditorialReviewCard item={item.item} onPress={() => openEditorial(item.item)} />
          ) : (
            <ReviewCard
              review={item.item}
              authorName={item.item.author_name}
              authorAvatar={item.item.author_avatar}
              onPress={() =>
                router.push({ pathname: '/review/[id]', params: { id: String(item.item.id) } })
              }
            />
          )
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="MEDIAMACK"
              eyebrow="HONEST REVIEWS"
              brand
              actions={
                <>
                  <Pressable
                    onPress={() => router.push('/search')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Search reviews"
                  >
                    <Ionicons name="search" size={22} color={theme.text} />
                  </Pressable>
                  <Pressable
                    onPress={() => router.push('/notifications')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Notifications"
                  >
                    <Ionicons name="notifications-outline" size={22} color={theme.text} />
                  </Pressable>
                </>
              }
            />

            <View style={styles.hero}>
              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>HONEST REVIEWS</Text>
                <Text style={styles.heroTitle}>Find out what is worth your time.</Text>
                <Text style={styles.heroSubtitle}>
                  Real reviews and community discussions, all in one place.
                </Text>
              </View>
              <View style={styles.heroArt}>
                <Ionicons name="star" size={30} color={theme.accent} />
              </View>
            </View>

            <AdSlot />

            <Pressable
              style={styles.sectionHeader}
              onPress={() => router.navigate('/site')}
              accessibilityRole="button"
              accessibilityLabel="Open the Gistwheel community"
            >
              <View style={styles.sectionHeaderCopy}>
                <Text style={styles.sectionTitle}>Recent Community Activity</Text>
                <Text style={styles.sectionMeta}>Latest posts and discussions from the community</Text>
              </View>
              {communityActivity.isSuccess && activityItems.length > 0 ? (
                <View style={styles.sectionHeaderAction}>
                  <Text style={styles.sectionHeaderLink}>View all</Text>
                  <Ionicons name="arrow-forward" size={15} color={theme.primary} />
                </View>
              ) : null}
            </Pressable>
            {communityActivity.isPending ? <LoadingState label="Loading community activity…" /> : null}
            {communityActivity.isError ? (
              <ErrorState
                message={
                  communityActivity.error instanceof Error
                    ? communityActivity.error.message
                    : 'Could not load community activity.'
                }
                onRetry={() => communityActivity.refetch()}
              />
            ) : null}
            {communityActivity.isSuccess && activityItems.length === 0 ? (
              <EmptyState
                title="No activity yet"
                message="Check back soon for new community posts."
              />
            ) : null}
            {communityActivity.isSuccess && activityItems.length > 0 ? (
              <View style={styles.activityList}>
                {activityItems.slice(0, 3).map((item) => (
                  <CommunityActivityCard key={String(item.id)} item={item} />
                ))}
              </View>
            ) : null}

            {reviewerLeaders.length > 0 || requesterLeaders.length > 0 ? (
              <View style={styles.leadersWrap}>
                {reviewerLeaders.length > 0 ? (
                  <LeaderSection title="Top reviewers" subtitle="Most helpful reviews" styles={styles}>
                    {reviewerLeaders.map((leader) => (
                      <ReviewerCard
                        key={`reviewer-${leader.userId}`}
                        leader={leader}
                        onPress={() => openLeader(leader)}
                        styles={styles}
                      />
                    ))}
                  </LeaderSection>
                ) : null}
                {requesterLeaders.length > 0 ? (
                  <LeaderSection title="Top requesters" subtitle="Requests fulfilled" styles={styles}>
                    {requesterLeaders.map((leader) => (
                      <RequesterCard
                        key={`requester-${leader.userId}`}
                        leader={leader}
                        onPress={() => openLeader(leader)}
                        styles={styles}
                      />
                    ))}
                  </LeaderSection>
                ) : null}
              </View>
            ) : null}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Latest reviews</Text>
              <Text style={styles.sectionMeta}>
                {reviews.data?.pages[0]?.source === 'companion'
                  ? 'Editorial + community'
                  : 'Website feed'}
              </Text>
            </View>

            {schemaCategories.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip label="All" active={!schema} onPress={() => setSchema(undefined)} />
                {schemaCategories.map((category) => {
                  const id = String(category.id);
                  return (
                    <Chip
                      key={id}
                      label={category.name || id}
                      active={schema === id}
                      onPress={() => setSchema(id)}
                    />
                  );
                })}
              </ScrollView>
            ) : null}

            {reviews.isPending ? <LoadingState label="Loading the latest reviews…" /> : null}
            {reviews.isError ? (
              <ErrorState
                message={reviews.error instanceof Error ? reviews.error.message : 'Could not load reviews.'}
                onRetry={() => reviews.refetch()}
              />
            ) : null}
            {reviews.isSuccess && rows.length === 0 ? (
              <EmptyState
                title="Nothing here yet"
                message="Try another category or check back soon."
              />
            ) : null}
          </View>
        }
        ListFooterComponent={
          reviews.hasNextPage ? (
            <View style={styles.footer}>
              <Button
                title={reviews.isFetchingNextPage ? 'Loading…' : 'Load more reviews'}
                variant="secondary"
                loading={reviews.isFetchingNextPage}
                onPress={() => reviews.fetchNextPage()}
              />
            </View>
          ) : undefined
        }
        refreshing={reviews.isRefetching && !reviews.isFetchingNextPage}
        onRefresh={() => reviews.refetch()}
      />
    </SafeAreaView>
  );
}

function CommunityActivityCard({ item }: { item: GistwheelFeedItem }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const router = useRouter();

  const meta = item.link_meta ?? {};
  const authorName = item.author?.display_name?.trim() || 'Gistwheel member';
  const title = meta.title?.trim() || 'Community discussion';
  const body = stripHtml(item.content_html || item.content || '');
  const description = meta.description ? stripHtml(meta.description) : '';
  const url = meta.url || item.link_url;
  const safeUrl = url ? safeWebUrl(url) : undefined;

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
  const topicId = topicQuery.data?.canOpenNative !== false ? topicQuery.data?.topicId : undefined;

  const open = () => {
    if (articleId) {
      router.push({ pathname: '/gistwheel/article/[id]', params: { id: String(articleId) } });
      return;
    }
    if (topicId) {
      router.push({ pathname: '/community/topic/[id]', params: { id: String(topicId) } });
      return;
    }
    if (safeUrl) void openExternalUrl(safeUrl);
  };

  const pinned = Boolean(item.is_pinned || item.is_announcement);
  const typeLabel = item.type
    ? item.type.charAt(0).toUpperCase() + item.type.slice(1)
    : 'Discussion';

  return (
    <View style={styles.activityCard}>
      <Pressable
        onPress={open}
        disabled={!articleId && !topicId && !safeUrl}
        style={({ pressed }) => [styles.activityPress, pressed ? { opacity: 0.92 } : null]}
        android_ripple={{ color: theme.surfaceAlt }}
        accessibilityRole="button"
      >
        <View style={styles.activityTop}>
          <Avatar name={authorName} uri={item.author?.avatar_url} size={36} />
          <View style={styles.authorBlock}>
            <Text style={styles.author} numberOfLines={1}>
              {authorName}
            </Text>
            <Text style={styles.time} numberOfLines={1}>
              {relativeTime(item.created_at_gmt || item.created_at)}
            </Text>
          </View>
          {pinned ? <Ionicons name="pin" size={15} color={theme.primary} /> : null}
        </View>

        {body ? (
          <Text style={styles.body} numberOfLines={3}>
            {body}
          </Text>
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
            <Text style={styles.linkAction}>{articleId ? 'Read article' : topicId ? 'Open topic' : safeUrl ? 'Open discussion' : 'Unavailable'}</Text>
            <Ionicons name="arrow-forward" size={15} color={theme.community} />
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
    </View>
  );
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

function LeaderSection({
  title,
  subtitle,
  styles,
  children,
}: {
  title: string;
  subtitle: string;
  styles: HomeStyles;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.leaderSection}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionMeta}>{subtitle}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {children}
      </ScrollView>
      <View style={styles.leaderDivider} />
    </View>
  );
}

function ReviewerCard({
  leader,
  onPress,
  styles,
}: {
  leader: ReviewerLeader;
  onPress: () => void;
  styles: HomeStyles;
}) {
  return (
    <Pressable onPress={onPress} style={styles.leaderCard}>
      <Text style={styles.leaderName} numberOfLines={1}>
        {leader.name}
      </Text>
      <Text style={styles.leaderStat}>
        {leader.reviews} reviews · {leader.average.toFixed(1)} avg
      </Text>
      <Text style={styles.leaderSubStat}>{leader.helpful} helpful votes</Text>
      {leader.verified ? <Text style={styles.leaderBadge}>VERIFIED</Text> : null}
    </Pressable>
  );
}

function RequesterCard({
  leader,
  onPress,
  styles,
}: {
  leader: RequesterLeader;
  onPress: () => void;
  styles: HomeStyles;
}) {
  return (
    <Pressable onPress={onPress} style={styles.leaderCard}>
      <Text style={styles.leaderName} numberOfLines={1}>
        {leader.name}
      </Text>
      <Text style={styles.leaderStat}>
        {leader.requests} requests · {leader.fulfilled} fulfilled
      </Text>
    </Pressable>
  );
}

type HomeStyles = ReturnType<typeof makeStyles>;

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    heroCopy: { flex: 1, paddingRight: spacing.md },
    heroEyebrow: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
    heroTitle: { color: theme.text, fontSize: 21, fontWeight: '800', lineHeight: 27, marginTop: spacing.xs },
    heroSubtitle: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
    heroArt: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: theme.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    leadersWrap: { marginBottom: spacing.md },
    leaderSection: { marginTop: spacing.sm },
    leaderCard: {
      minWidth: 168,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.md,
      marginRight: spacing.sm,
    },
    leaderName: { color: theme.text, fontSize: 14, fontWeight: '800' },
    leaderStat: { color: theme.primary, fontSize: 12, fontWeight: '700', marginTop: 6 },
    leaderSubStat: { color: theme.textMuted, fontSize: 11, marginTop: 3 },
    leaderBadge: { color: theme.community, fontSize: 9, fontWeight: '900', marginTop: 6 },
    leaderDivider: { height: 1, backgroundColor: theme.border, marginTop: spacing.sm },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    sectionHeaderCopy: { flex: 1, paddingRight: spacing.sm },
    sectionHeaderAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 2 },
    sectionHeaderLink: { color: theme.primary, fontSize: 12, fontWeight: '800' },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800' },
    sectionMeta: { color: theme.textMuted, fontSize: 11 },
    chips: { paddingRight: spacing.md, marginBottom: spacing.sm },
    activityList: { marginBottom: spacing.md },
    activityCard: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    activityPress: { flex: 1 },
    activityTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    authorBlock: { flex: 1 },
    author: { color: theme.text, fontSize: 14, fontWeight: '700' },
    time: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    body: { color: theme.text, fontSize: 14, lineHeight: 20, marginTop: spacing.md },
    linkBody: {
      marginTop: spacing.md,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: theme.background,
    },
    linkTitle: { color: theme.text, fontSize: 15, fontWeight: '800', lineHeight: 21 },
    description: { color: theme.textMuted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
    linkFooter: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm },
    linkAction: { color: theme.community, fontSize: 12, fontWeight: '800' },
    stats: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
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
