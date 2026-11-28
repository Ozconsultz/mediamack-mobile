import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AdSlot } from '@/components/AdSlot';
import { AppHeader } from '@/components/AppHeader';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { QUERY_KEYS } from '@/config';
import { getReviews } from '@/lib/gistwheel';
import { getUsers } from '@/lib/wp';
import { spacing, useAppTheme } from '@/theme';

export default function ReviewsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user } = useAuth();
  const styles = makeStyles(theme);

  const reviews = useInfiniteQuery({
    queryKey: [QUERY_KEYS.reviews, 'all'],
    queryFn: ({ pageParam, signal }) =>
      getReviews({ page: pageParam as number, perPage: 10 }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });

  const items = reviews.data?.pages.flatMap((page) => page.reviews) ?? [];
  const userIds = useMemo(() => Array.from(new Set(items.map((item) => item.user_id).filter(Boolean))), [items]);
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <ReviewCard
            review={item}
            authorName={authorMap.get(item.user_id)?.name}
            authorAvatar={authorMap.get(item.user_id)?.avatar}
            onPress={() => router.push({ pathname: '/review/[id]', params: { id: String(item.id) } })}
          />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Community reviews"
              subtitle="Real experiences from the Mediamack community."
            />
            <AdSlot height={64} />
            <Button
              title="Write a review"
              onPress={() =>
                user
                  ? router.push('/search?pickForReview=1')
                  : router.push('/login?next=/search%3FpickForReview%3D1')
              }
            />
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
  });
}
