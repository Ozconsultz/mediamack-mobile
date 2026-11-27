import { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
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
    () => new Map((authors.data ?? []).map((entry) => [entry.id, entry.name])),
    [authors.data],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <ReviewCard review={item} authorName={authorMap.get(item.user_id)} />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>Community reviews</Text>
            <Text style={styles.subtitle}>Real experiences from the Mediamack community.</Text>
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
    header: { paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
    title: { color: theme.text, fontSize: 26, fontWeight: '800' },
    subtitle: { color: theme.textMuted, fontSize: 14, marginBottom: spacing.sm },
  });
}
