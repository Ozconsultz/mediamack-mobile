import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { SITE_URL } from '@/config';
import { openExternalUrl } from '@/lib/browser';
import { getRequests } from '@/lib/gistwheel';
import { formatDate } from '@/lib/html';
import { radius, spacing, useAppTheme } from '@/theme';

export default function RequestsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);

  const query = useQuery({
    queryKey: ['review-requests'],
    queryFn: ({ signal }) => getRequests(50, signal),
    staleTime: 60 * 1000,
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={query.data ?? []}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.status}>{item.status}</Text>
            </View>
            <Text style={styles.schema}>{item.schema}</Text>
            <View style={styles.metaRow}>
              {typeof item.votes === 'number' ? (
                <Text style={styles.meta}>{item.votes} votes</Text>
              ) : null}
              {item.created_at ? <Text style={styles.meta}>{formatDate(item.created_at)}</Text> : null}
            </View>
          </Card>
        )}
        contentContainerStyle={styles.content}
        refreshing={query.isRefetching}
        onRefresh={() => query.refetch()}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="Review requests"
              subtitle="What the community wants reviewed next"
              showBack
            />
            <Button title="REQUEST A REVIEW" onPress={() => router.push('/request-review')} />
            <View style={styles.gap} />
            <Button
              title="Open community requests"
              variant="secondary"
              onPress={() => void openExternalUrl(`${SITE_URL}/requests/`)}
            />
            <View style={styles.gap} />
          </View>
        }
        ListEmptyComponent={
          query.isPending ? (
            <LoadingState label="Loading requests…" />
          ) : query.isError ? (
            <ErrorState message={requestErrorMessage(query.error)} onRetry={() => query.refetch()} />
          ) : (
            <EmptyState title="No requests yet" message="Community review requests will appear here." />
          )
        }
      />
    </SafeAreaView>
  );
}

function requestErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Could not load requests.';
  if (/cannot view|forbidden|moderat|not authorized/i.test(message)) {
    return 'This site is using an older request board that requires moderator access. Ask the site administrator to update the Mediamack companion plugin.';
  }
  if (/sign in|token|unauthori[sz]ed|401/i.test(message)) {
    return 'Sign in again to view review requests.';
  }
  return message;
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    gap: { height: spacing.sm },
    card: { marginBottom: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    title: { color: theme.text, fontSize: 14, fontWeight: '800', flex: 1 },
    status: {
      color: theme.primary,
      fontSize: 10,
      fontWeight: '800',
      textTransform: 'uppercase',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    schema: { color: theme.textMuted, fontSize: 11, marginTop: spacing.xs },
    metaRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
    meta: { color: theme.textMuted, fontSize: 11 },
  });
}
