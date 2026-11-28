import { useCallback, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { PostCard } from '@/components/PostCard';
import { Button, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { getBookmarks, toggleBookmark } from '@/lib/storage';
import { getCategories, getPosts } from '@/lib/wp';
import { radius, spacing, useAppTheme } from '@/theme';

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
        renderItem={({ item, index }) => (
          <PostCard
            post={item}
            featured={index === 0}
            bookmarked={bookmarks.includes(item.id)}
            onToggleBookmark={handleBookmark}
          />
        )}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.topBar}>
              <View style={styles.brand}>
                <View style={styles.brandMark}>
                  <Ionicons name="sparkles" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.brandText}>MEDIAMACK</Text>
              </View>
              <View style={styles.actions}>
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
              </View>
            </View>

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

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Latest reviews</Text>
              <Text style={styles.sectionMeta}>Updated regularly</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              <Chip label="All" active={category === undefined} onPress={() => setCategory(undefined)} />
              {categories.data?.map((item) => (
                <Chip
                  key={item.id}
                  label={item.name}
                  active={category === item.id}
                  onPress={() => setCategory(item.id)}
                />
              ))}
            </ScrollView>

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
            <View style={styles.footer}>
              <Button
                title={posts.isFetchingNextPage ? 'Loading…' : 'Load more reviews'}
                variant="secondary"
                loading={posts.isFetchingNextPage}
                onPress={() => posts.fetchNextPage()}
              />
            </View>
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
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    brandMark: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: theme.community,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brandText: { color: theme.text, fontSize: 13, fontWeight: '900', letterSpacing: 1.3 },
    actions: { flexDirection: 'row', gap: spacing.lg },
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
