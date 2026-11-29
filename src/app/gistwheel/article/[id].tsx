import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { ArticleHtml } from '@/components/ArticleHtml';
import {
  AtAGlanceCard,
  AuthorVerificationCard,
  FaqCard,
  ReviewLinksCard,
  ReviewScoreSummary,
  scoreMax,
} from '@/components/ReviewParity';
import { Button, Card, ErrorState, LoadingState, Rating } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl } from '@/lib/browser';
import { getReviewSummary } from '@/lib/gistwheel';
import { getGistwheelArticleById } from '@/lib/gistwheelArticles';
import { formatDate, stripHtml } from '@/lib/html';
import { radius, spacing, useAppTheme } from '@/theme';

export default function GistwheelArticleScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  const query = useQuery({
    queryKey: ['gistwheel-article', id],
    queryFn: ({ signal }) => getGistwheelArticleById(id, signal),
    enabled: id > 0,
  });
  const post = query.data;
  const summary = useQuery({
    queryKey: [QUERY_KEYS.reviewSummary, post?.id ?? 0],
    queryFn: ({ signal }) => getReviewSummary(post!.id, signal),
    enabled: Boolean(post?.id),
  });

  if (query.isPending) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Loading Gistwheel article…" />
      </SafeAreaView>
    );
  }
  if (query.isError || !post) {
    return (
      <SafeAreaView style={styles.safe}>
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Article not found.'}
          onRetry={() => query.refetch()}
        />
      </SafeAreaView>
    );
  }

  const title = stripHtml(post.title.rendered);
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const hero = media?.media_details?.sizes?.medium_large?.source_url ?? media?.source_url;
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? 'Gistwheel';
  const summaryData = summary.data;
  const aggregateMax = scoreMax(summaryData?.aggregate?.max ?? summaryData?.display?.max, 5);
  const average = Number(summaryData?.display?.rating ?? summaryData?.aggregate?.average ?? 0);
  const count = Number(summaryData?.aggregate?.count ?? 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppHeader
          title="Gistwheel article"
          showBack
          actions={
            <Pressable
              onPress={() => void Share.share({ message: `${title}\n${post.link}`, url: post.link })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Share article"
            >
              <Ionicons name="share-outline" size={21} color={theme.text} />
            </Pressable>
          }
        />

        <View style={styles.card}>
          {hero ? <Image source={hero} style={styles.hero} contentFit="cover" /> : null}
          <View style={styles.body}>
            <View style={styles.pill}>
              <Text style={styles.pillText} numberOfLines={1}>{category.toUpperCase()}</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.meta}>{formatDate(post.date)}</Text>
            <View style={styles.divider} />
            <ArticleHtml
              html={post.content.rendered}
              {...({ protected: post.content?.protected, fallbackUrl: post.link } as any)}
            />
          </View>
        </View>

        {count > 0 || average > 0 ? (
          <Card style={{ marginTop: spacing.md }}>
            <Text style={styles.sectionTitle}>Review summary</Text>
            <View style={styles.ratingRow}>
              <Rating value={(average / aggregateMax) * 5} size={18} />
              <Text style={styles.ratingValue}>{average.toFixed(1)}/{aggregateMax}</Text>
              <Text style={styles.meta}>{count} review{count === 1 ? '' : 's'}</Text>
            </View>
          </Card>
        ) : null}

        <ReviewScoreSummary
          editorial={summaryData?.editorial}
          community={summaryData?.communityScore ?? (count > 0 ? { score: average, max: aggregateMax, count } : undefined)}
          aggregateMax={aggregateMax}
          aggregateAverage={average}
          aggregateCount={count}
        />
        <AtAGlanceCard items={summaryData?.atAGlance as any} />
        <ReviewLinksCard links={(summaryData?.reviewLinks ?? summaryData?.links) as any} />
        <FaqCard items={summaryData?.faq as any} />
        <AuthorVerificationCard verification={summaryData?.authorVerification as any} />

        <Button
          title={user ? 'Write a review' : 'Sign in to review'}
          onPress={() =>
            user
              ? router.push({ pathname: '/review/new', params: { postId: String(post.id), postTitle: title } })
              : router.push(`/login?next=${encodeURIComponent(`/review/new?postId=${post.id}&postTitle=${encodeURIComponent(title)}`)}` as never)
          }
        />

        <Button
          title="View original article on Gistwheel"
          variant="secondary"
          onPress={() => void openExternalUrl(post.link)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xxl },
    card: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      overflow: 'hidden',
    },
    hero: { width: '100%', height: 190, backgroundColor: theme.surfaceAlt },
    body: { padding: spacing.lg },
    pill: {
      alignSelf: 'flex-start',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      marginBottom: spacing.sm,
    },
    pillText: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    title: { color: theme.text, fontSize: 23, fontWeight: '800', lineHeight: 30 },
    meta: { color: theme.textMuted, fontSize: 12, marginTop: spacing.sm },
    divider: { height: 1, backgroundColor: theme.border, marginVertical: spacing.md },
    sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.sm },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    ratingValue: { color: theme.text, fontSize: 16, fontWeight: '800' },
  });
}
