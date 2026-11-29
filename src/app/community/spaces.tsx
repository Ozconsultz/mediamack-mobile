import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import {
  getCommunitySpaces,
  type CommunitySpace,
} from '@/lib/gistwheelCommunity';
import { asArray } from '@/lib/guards';
import { spacing, useAppTheme } from '@/theme';

export default function CommunitySpacesScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);

  const spaces = useQuery({
    queryKey: [QUERY_KEYS.gistwheelSpaces, 'all'],
    queryFn: ({ signal }) => getCommunitySpaces({ perPage: 50, signal }),
    staleTime: 10 * 60 * 1000,
  });

  const items = asArray<CommunitySpace>(spaces.data?.items);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <SpaceRow
            space={item}
            onPress={() =>
              router.push({ pathname: '/community/space/[slug]', params: { slug: item.slug } })
            }
          />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Community spaces"
              subtitle="Communities you can browse and join"
              showBack
            />
            <View style={styles.hero}>
              <Text style={styles.heroEyebrow}>COMMUNITIES</Text>
              <Text style={styles.heroTitle}>Find your people.</Text>
              <Text style={styles.heroBody}>
                Open a space to read its topics, join the conversation, or start a new topic.
              </Text>
            </View>
            <View style={styles.primaryAction}>
              <Button title="Start a topic" onPress={() => router.push('/community/new')} />
            </View>
            {spaces.isPending ? <LoadingState label="Loading spaces…" /> : null}
            {spaces.isError ? (
              <ErrorState
                message={spaces.error instanceof Error ? spaces.error.message : 'Could not load spaces.'}
                onRetry={() => spaces.refetch()}
              />
            ) : null}
            {spaces.isSuccess && items.length === 0 ? (
              <EmptyState
                title="No spaces yet"
                message="Community spaces will appear here once the site has created them."
              />
            ) : null}
          </View>
        }
        refreshing={spaces.isRefetching}
        onRefresh={() => spaces.refetch()}
      />
    </SafeAreaView>
  );
}

function SpaceRow({ space, onPress }: { space: CommunitySpace; onPress: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <Card onPress={onPress} style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {space.name}
        </Text>
        {space.isJoined ? (
          <Text style={styles.joined}>JOINED</Text>
        ) : (
          <Text style={styles.members}>{space.memberCount ?? 0} members</Text>
        )}
      </View>
      {space.description ? (
        <Text style={styles.rowBody} numberOfLines={2}>
          {space.description}
        </Text>
      ) : null}
      <Text style={styles.rowMeta}>
        {space.postCount ?? 0} topics{space.visibility ? ` · ${space.visibility}` : ''}
      </Text>
    </Card>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    hero: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 14,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    heroEyebrow: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
    heroTitle: { color: theme.text, fontSize: 19, fontWeight: '800', marginTop: 4 },
    heroBody: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
    primaryAction: { marginBottom: spacing.md },
    row: { marginBottom: spacing.sm },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    rowTitle: { flex: 1, color: theme.text, fontSize: 15, fontWeight: '800' },
    joined: { color: theme.community, fontSize: 10, fontWeight: '900' },
    members: { color: theme.textMuted, fontSize: 11 },
    rowBody: { color: theme.textMuted, fontSize: 13, lineHeight: 18, marginTop: spacing.xs },
    rowMeta: { color: theme.textMuted, fontSize: 11, marginTop: spacing.sm },
  });
}
