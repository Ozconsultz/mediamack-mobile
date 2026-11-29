import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AdSlot } from '@/components/AdSlot';
import { AppHeader } from '@/components/AppHeader';
import { EditorialReviewCard } from '@/components/EditorialReviewCard';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { openExternalUrl } from '@/lib/browser';
import { getAppReviewFeed, getFallbackReviewFeed } from '@/lib/gistwheel';
import { asArray } from '@/lib/guards';
import { getPreference, savePreference } from '@/lib/storage';
import type { CommunityReviewItem, EditorialReviewItem } from '@/lib/types';
import { getUsers } from '@/lib/wp';
import { spacing, useAppTheme } from '@/theme';

type ReviewFilter = 'all' | 'editorial' | 'community';

type ReviewRow =
  | { kind: 'section'; id: string; title: string }
  | { kind: 'editorial'; id: string; item: EditorialReviewItem }
  | { kind: 'community'; id: string; item: CommunityReviewItem };

export default function ReviewsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { capabilities } = useServer();
  const styles = makeStyles(theme);
  const [filter, setFilter] = useState<ReviewFilter>(() =>
    getPreference<ReviewFilter>('reviews.filter', 'all'),
  );

  const chooseFilter = (value: ReviewFilter) => {
    setFilter(value);
    savePreference('reviews.filter', value);
  };

  const categoryId = useMemo(() => {
    const categories = capabilities.config?.categories ?? [];
    const match = categories.find(
      (category) =>
        category.slug === 'reviews' || (category.name ?? '').trim().toLowerCase() === 'reviews',
    );
    return Number(match?.id ?? 463) || 463;
  }, [capabilities.config?.categories]);

  const reviews = useInfiniteQuery({
    queryKey: [QUERY_KEYS.reviewFeed, categoryId],
    queryFn: async ({ pageParam, signal }) => {
      const page = Number(pageParam ?? 1);
      try {
        return await getAppReviewFeed(page, 10, signal);
      } catch {
        return getFallbackReviewFeed({ categoryId, page, perPage: 10, signal });
      }
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last && last.page < last.totalPages ? last.page + 1 : undefined,
  });

  const feedItems = useMemo(
    () =>
      asArray<{ items?: unknown[] }>(reviews.data?.pages).flatMap((page) =>
        asArray<unknown>(page?.items),
      ),
    [reviews.data],
  );
  const editorial = feedItems.filter(
    (item): item is EditorialReviewItem =>
      Boolean(item) && (item as { kind?: string }).kind === 'editorial',
  );
  const community = feedItems.filter(
    (item): item is CommunityReviewItem =>
      Boolean(item) && (item as { kind?: string }).kind === 'community',
  );

  const rows = useMemo<ReviewRow[]>(() => {
    const result: ReviewRow[] = [];
    if (filter !== 'community' && editorial.length > 0) {
      result.push({ kind: 'section', id: 'section-editorial', title: 'Editorial reviews' });
      editorial.forEach((item) => result.push({ kind: 'editorial', id: item.id, item }));
    }
    if (filter !== 'editorial' && community.length > 0) {
      result.push({ kind: 'section', id: 'section-community', title: 'Community reviews' });
      community.forEach((item) => result.push({ kind: 'community', id: `review-${item.id}`, item }));
    }
    return result;
  }, [editorial, community, filter]);

  const userIds = useMemo(
    () => Array.from(new Set(community.map((item) => item.user_id).filter(Boolean))),
    [community],
  );
  const authors = useQuery({
    queryKey: [QUERY_KEYS.users, userIds.join(',')],
    queryFn: () => getUsers(userIds),
    enabled: userIds.length > 0,
    staleTime: 24 * 60 * 60 * 1000,
  });
  const authorMap = useMemo(
    () =>
      new Map(
        (authors.data ?? []).map((entry) => [
          entry.id,
          {
            name: entry.name,
            avatar:
              entry.avatar_urls?.['96'] ?? entry.avatar_urls?.['48'] ?? entry.avatar_urls?.['24'],
          },
        ]),
      ),
    [authors.data],
  );

  const openEditorial = (item: EditorialReviewItem) => {
    if (item.slug) {
      router.push({ pathname: '/post/[slug]', params: { slug: item.slug } });
      return;
    }
    if (item.permalink) void openExternalUrl(item.permalink);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => {
          if (item.kind === 'section') {
            return <Text style={styles.section}>{item.title}</Text>;
          }
          if (item.kind === 'editorial') {
            return (
              <EditorialReviewCard item={item.item} onPress={() => openEditorial(item.item)} />
            );
          }
          return (
            <ReviewCard
              review={item.item}
              authorName={authorMap.get(item.item.user_id)?.name ?? item.item.author_name}
              authorAvatar={authorMap.get(item.item.user_id)?.avatar ?? item.item.author_avatar}
              onPress={() => router.push({ pathname: '/review/[id]', params: { id: String(item.item.id) } })}
            />
          );
        }}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Reviews"
              subtitle="Editorial verdicts and real community experiences."
            />
            <AdSlot height={64} />
            <View style={styles.filterRow}>
              {(['all', 'editorial', 'community'] as const).map((value) => (
                <Chip
                  key={value}
                  label={value === 'all' ? 'All' : value === 'editorial' ? 'Editorial' : 'Community'}
                  active={filter === value}
                  onPress={() => chooseFilter(value)}
                />
              ))}
            </View>
            <Button
              title="Write a review"
              onPress={() =>
                user
                  ? router.push('/search?pickForReview=1')
                  : router.push('/login?next=/search%3FpickForReview%3D1')
              }
            />
            <View style={styles.headerGap} />
            <Button
              title="REQUEST A REVIEW"
              variant="secondary"
              onPress={() =>
                user
                  ? router.push('/request-review')
                  : router.push('/login?next=/request-review')
              }
            />
            <View style={styles.headerGap} />
            <Button
              title="View review requests"
              variant="secondary"
              onPress={() => router.push('/requests')}
            />
            <View style={styles.headerGap} />
          </View>
        }
        ListEmptyComponent={
          reviews.isPending ? (
            <LoadingState label="Loading reviews…" />
          ) : reviews.isError ? (
            <ErrorState
              message={reviews.error instanceof Error ? reviews.error.message : 'Could not load reviews.'}
              onRetry={() => reviews.refetch()}
            />
          ) : (
            <EmptyState title="No reviews yet" message="Be the first to share your experience." />
          )
        }
        ListFooterComponent={
          reviews.hasNextPage ? (
            <Button
              title={reviews.isFetchingNextPage ? 'Loading…' : 'Load more'}
              variant="secondary"
              loading={reviews.isFetchingNextPage}
              onPress={() => reviews.fetchNextPage()}
            />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    section: {
      color: theme.text,
      fontSize: 17,
      fontWeight: '800',
      marginTop: spacing.sm,
      marginBottom: spacing.sm,
    },
    filterRow: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm },
    headerGap: { height: spacing.xs },
  });
}
