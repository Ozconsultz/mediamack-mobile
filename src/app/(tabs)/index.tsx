import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AdSlot } from '@/components/AdSlot';
import { AppHeader } from '@/components/AppHeader';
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
import { asArray } from '@/lib/guards';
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
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800' },
    sectionMeta: { color: theme.textMuted, fontSize: 11 },
    chips: { paddingRight: spacing.md, marginBottom: spacing.sm },
    footer: { marginTop: spacing.sm, marginBottom: spacing.md },
  });
}
