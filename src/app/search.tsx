import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { PostCard } from '@/components/PostCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { stripHtml } from '@/lib/html';
import { getPosts } from '@/lib/wp';
import { spacing, useAppTheme } from '@/theme';

export default function SearchScreen() {
  const params = useLocalSearchParams<{ pickForReview?: string }>();
  const pickForReview = params.pickForReview === '1';
  const router = useRouter();
  const theme = useAppTheme();
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');
  const styles = makeStyles(theme);

  const results = useQuery({
    queryKey: [QUERY_KEYS.search, term],
    queryFn: () => getPosts({ search: term, perPage: 20 }),
    enabled: term.trim().length >= 2,
  });
  const items = results.data?.posts ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) =>
          pickForReview ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/review/new',
                  params: { postId: String(item.id), postTitle: stripHtml(item.title.rendered) },
                })
              }
              style={styles.pickRow}
            >
              <Text style={styles.pickTitle} numberOfLines={2}>
                {stripHtml(item.title.rendered)}
              </Text>
              <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
            </Pressable>
          ) : (
            <PostCard post={item} />
          )
        }
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <Pressable onPress={() => router.back()} hitSlop={8}>
                <Ionicons name="arrow-back" size={24} color={theme.text} />
              </Pressable>
              <Text style={styles.title}>{pickForReview ? 'Choose an item' : 'Search'}</Text>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => setTerm(text.trim())}
                returnKeyType="search"
                placeholder="Search articles and reviews"
                placeholderTextColor={theme.textMuted}
                style={styles.input}
              />
              <Pressable onPress={() => setTerm(text.trim())} style={styles.searchButton}>
                <Ionicons name="search" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
            {term.length > 0 && results.isPending ? <LoadingState label="Searching…" /> : null}
            {results.isError ? (
              <ErrorState message="Search is unavailable right now." onRetry={() => results.refetch()} />
            ) : null}
            {results.isSuccess && items.length === 0 ? (
              <EmptyState title="No matches" message={`Nothing found for “${term}”.`} />
            ) : null}
          </View>
        }
      />
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    title: { color: theme.text, fontSize: 22, fontWeight: '800' },
    inputRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    input: {
      flex: 1,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      paddingHorizontal: spacing.md,
      color: theme.text,
      minHeight: 46,
    },
    searchButton: { width: 46, height: 46, borderRadius: 12, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
    pickRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: spacing.md, marginBottom: spacing.sm },
    pickTitle: { color: theme.text, fontSize: 15, fontWeight: '700', flex: 1 },
  });
}
