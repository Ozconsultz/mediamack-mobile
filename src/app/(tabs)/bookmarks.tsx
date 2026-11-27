import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { PostCard } from '@/components/PostCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { getBookmarks, toggleBookmark } from '@/lib/storage';
import { getPostsByIds } from '@/lib/wp';
import { spacing, useAppTheme } from '@/theme';

export default function BookmarksScreen() {
  const theme = useAppTheme();
  const [ids, setIds] = useState<number[]>([]);
  const styles = makeStyles(theme);

  useFocusEffect(
    useCallback(() => {
      getBookmarks().then(setIds).catch(() => undefined);
    }, []),
  );

  const posts = useQuery({
    queryKey: [QUERY_KEYS.bookmarks, ids.join(',')],
    queryFn: () => getPostsByIds(ids),
    enabled: ids.length > 0,
  });

  const remove = async (id: number) => setIds(await toggleBookmark(id));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={posts.data ?? []}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <PostCard post={item} bookmarked onToggleBookmark={remove} />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<Text style={styles.title}>Saved for later</Text>}
        ListEmptyComponent={
          ids.length === 0 ? (
            <EmptyState
              title="No saved articles"
              message="Tap the bookmark icon on any article to keep it here for offline reading."
            />
          ) : posts.isPending ? (
            <LoadingState />
          ) : posts.isError ? (
            <ErrorState message="Could not load saved articles." onRetry={() => posts.refetch()} />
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
    title: { color: theme.text, fontSize: 26, fontWeight: '800', paddingTop: spacing.lg, paddingBottom: spacing.md },
  });
}
