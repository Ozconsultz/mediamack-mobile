import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { PostCard } from '@/components/PostCard';
import { Button, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { getBookmarks, toggleBookmark } from '@/lib/storage';
import { getCategories, getPosts } from '@/lib/wp';
import { spacing } from '@/theme';
import { useAppTheme } from '@/theme';

export default function HomeScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);
  const [category, setCategory] = useState<number | undefined>();
  const [bookmarks, setBookmarks] = useState<number[]>([]);

  const categories = useQuery({
    queryKey: [QUERY_KEYS.categories],
    queryFn: getCategories,
    staleTime: 24 * 60 * 60 * 1000,
  });

  const posts = useInfiniteQuery({
    queryKey: [QUERY_KEYS.posts, category ?? 'all'],
    queryFn: ({ pageParam, signal }) =>
      getPosts({ page: pageParam as number, perPage: 10, category }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });

  useFocusEffect(
    useCallback(() => {
      getBookmarks().then(setBookmarks).catch(() => undefined);
    }, []),
  );

  const handleBookmark = async (id: number) => {
    const next = await toggleBookmark(id);
    setBookmarks(next);
  };

  const items = posts.data?.pages.flatMap((page) => page.posts) ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            bookmarked={bookmarks.includes(item.id)}
            onToggleBookmark={handleBookmark}
          />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View>
                <Text style={styles.brand}>MEDIAMACK</Text>
                <Text style={styles.tagline}>Honest reviews for everything worth your time</Text>
              </View>
              <View style={styles.actions}>
                <Pressable onPress={() => router.push('/search')} hitSlop={8}>
                  <Ionicons name="search" size={23} color={theme.text} />
                </Pressable>
                <Pressable onPress={() => router.push('/notifications')} hitSlop={8}>
                  <Ionicons name="notifications-outline" size={23} color={theme.text} />
                </Pressable>
              </View>
            </View>
            <View style={styles.chips}>
              <Chip label="All" active={category === undefined} onPress={() => setCategory(undefined)} />
              {categories.data?.map((item) => (
                <Chip
                  key={item.id}
                  label={item.name}
                  active={category === item.id}
                  onPress={() => setCategory(item.id)}
                />
              ))}
            </View>
            {posts.isPending ? <LoadingState label="Loading the latest reviews…" /> : null}
            {posts.isError ? (
              <ErrorState
                message={posts.error instanceof Error ? posts.error.message : 'Could not load posts.'}
                onRetry={() => posts.refetch()}
              />
            ) : null}
            {posts.isSuccess && items.length === 0 ? (
              <EmptyState title="Nothing here yet" message="Try another category or check back soon." />
            ) : null}
          </View>
        }
        ListFooterComponent={
          posts.hasNextPage ? (
            <Button
              title={posts.isFetchingNextPage ? 'Loading…' : 'Load more'}
              variant="secondary"
              loading={posts.isFetchingNextPage}
              onPress={() => posts.fetchNextPage()}
            />
          ) : undefined
        }
        refreshing={posts.isRefetching && !posts.isFetchingNextPage}
        onRefresh={() => posts.refetch()}
      />
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.lg },
    brand: { color: theme.primary, fontSize: 13, fontWeight: '900', letterSpacing: 1.4 },
    tagline: { color: theme.text, fontSize: 20, fontWeight: '800', marginTop: spacing.xs, maxWidth: 260 },
    actions: { flexDirection: 'row', gap: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.md },
  });
}
