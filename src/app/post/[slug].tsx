import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { ArticleHtml } from '@/components/ArticleHtml';
import { ReviewCard } from '@/components/ReviewCard';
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
import { getReviewSummary, getReviews } from '@/lib/gistwheel';
import { asArray, asText } from '@/lib/guards';
import { formatDate, stripHtml } from '@/lib/html';
import { getBookmarks, toggleBookmark } from '@/lib/storage';
import type { Review } from '@/lib/types';
import { getPostBySlug } from '@/lib/wp';
import { radius, spacing, useAppTheme } from '@/theme';

export default function PostScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? '');
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const [bookmarked, setBookmarked] = useState(false);
  const styles = makeStyles(theme);

  const postQuery = useQuery({
    queryKey: [QUERY_KEYS.post, slug],
    queryFn: ({ signal }) => getPostBySlug(slug, signal),
    enabled: Boolean(slug),
  });
  const post = postQuery.data ?? null;

  useEffect(() => {
    if (!post?.id) return;
    getBookmarks()
      .then((ids) => setBookmarked(ids.includes(post.id)))
      .catch(() => undefined);
  }, [post?.id]);

  const summary = useQuery({
    queryKey: [QUERY_KEYS.reviewSummary, post?.id ?? 0],
    queryFn: ({ signal }) => getReviewSummary(post!.id, signal),
    enabled: Boolean(post?.id),
  });
  const reviews = useQuery({
    queryKey: [QUERY_KEYS.reviews, post?.id ?? 0],
    queryFn: ({ signal }) => getReviews({ targetPostId: post!.id, perPage: 5 }, signal),
    enabled: Boolean(post?.id),
  });

  if (postQuery.isPending) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Loading article…" />
      </SafeAreaView>
    );
  }
  if (postQuery.isError || !post) {
    return (
      <SafeAreaView style={styles.safe}>
        <ErrorState
          message={postQuery.error instanceof Error ? postQuery.error.message : 'Article not found.'}
          onRetry={() => postQuery.refetch()}
        />
      </SafeAreaView>
    );
  }

  const title = stripHtml(asText(post.title?.rendered));
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? 'Review';
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const heroImage =
    media?.media_details?.sizes?.medium_large?.source_url ??
    media?.source_url ??
    post.yoast_head_json?.og_image?.[0]?.url;
  const readMinutes = Math.max(1, Math.ceil(stripHtml(asText(post.content?.rendered)).length / 1000));
  const recentReviews = asArray<Review>(reviews.data?.reviews);
  const summaryData = summary.data;
  const aggregateMax = scoreMax(summaryData?.aggregate?.max ?? summaryData?.display?.max, 5);
  const average = Number(summaryData?.display?.rating ?? summaryData?.aggregate?.average ?? 0);
  const count = Number(summaryData?.aggregate?.count ?? 0);
  const summaryEditorial = summaryData?.editorial;
  const summaryCommunity = summaryData?.communityScore ?? (count > 0 ? { score: average, max: aggregateMax, count } : undefined);
  const handleBookmark = async () => {
    const ids = await toggleBookmark(post.id);
    setBookmarked(ids.includes(post.id));
  };

  const handleShare = () => {
    void Share.share({ message: `${title}\n${post.link}`, url: post.link });
  };

  const reviewNow = () => {
    router.push({
      pathname: '/review/new',
      params: { postId: String(post.id), postTitle: title },
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppHeader
          title="Article"
          showBack
          actions={
            <>
              <Pressable
                onPress={handleShare}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Share article"
              >
                <Ionicons name="share-outline" size={22} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={handleBookmark}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={bookmarked ? 'Remove bookmark' : 'Bookmark article'}
              >
                <Ionicons
                  name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                  size={22}
                  color={theme.primary}
                />
              </Pressable>
            </>
          }
        />

        <View style={styles.articleCard}>
          {heroImage ? (
            <Image source={heroImage} style={styles.heroImage} contentFit="cover" transition={180} />
          ) : null}
          <View style={styles.articleTop}>
            <View style={styles.categoryPill}>
              <Text style={styles.categoryText} numberOfLines={1}>
                {category.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={theme.textMuted} />
              <Text style={styles.meta}>{formatDate(post.date)}</Text>
              <Text style={styles.metaDot}>·</Text>
              <Text style={styles.meta}>{readMinutes} min read</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.articleBody}>
            <ArticleHtml
              html={post.content.rendered}
              protected={post.content?.protected}
              fallbackUrl={post.link}
            />
          </View>
        </View>

        <Card style={styles.ratingCard}>
          <Text style={styles.sectionTitle}>Review summary</Text>
          {count > 0 || average > 0 ? (
            <View style={styles.ratingRow}>
              <Rating value={(average / aggregateMax) * 5} size={20} />
              <Text style={styles.ratingValue}>{average.toFixed(1)}/{aggregateMax}</Text>
              <Text style={styles.ratingCount}>{count} review{count === 1 ? '' : 's'}</Text>
            </View>
          ) : (
            <Text style={styles.muted}>No reviews yet — be the first.</Text>
          )}
          <Button
            title={user ? 'Write a review' : 'Sign in to review'}
            onPress={() => (user ? reviewNow() : router.push(`/login?next=/review/new%3FpostId%3D${post.id}`))}
          />
        </Card>

        <ReviewScoreSummary
          editorial={summaryEditorial}
          community={summaryCommunity}
          aggregateMax={aggregateMax}
          aggregateAverage={average}
          aggregateCount={count}
        />
        <AtAGlanceCard items={summaryData?.atAGlance as any} />
        <ReviewLinksCard links={(summaryData?.reviewLinks ?? summaryData?.links) as any} />
        <FaqCard items={summaryData?.faq as any} />
        <AuthorVerificationCard verification={summaryData?.authorVerification as any} />

        {recentReviews.length > 0 ? (
          <View style={styles.reviewsBlock}>
            <Text style={styles.sectionTitle}>Recent reviews</Text>
            {recentReviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                onPress={() => router.push({ pathname: '/review/[id]', params: { id: String(review.id) } })}
              />
            ))}
          </View>
        ) : null}

        <Button
          title="View full article on the website"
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
    articleCard: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      overflow: 'hidden',
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    heroImage: { width: '100%', height: 200, backgroundColor: theme.surfaceAlt },
    articleTop: { padding: spacing.lg },
    categoryPill: {
      alignSelf: 'flex-start',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      marginBottom: spacing.sm,
    },
    categoryText: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    title: { color: theme.text, fontSize: 24, fontWeight: '800', lineHeight: 31 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.md },
    meta: { color: theme.textMuted, fontSize: 12 },
    metaDot: { color: theme.textMuted, fontSize: 12 },
    divider: { height: 1, backgroundColor: theme.border },
    articleBody: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
    ratingCard: { marginTop: spacing.lg },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800', marginBottom: spacing.md },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    ratingValue: { color: theme.text, fontSize: 18, fontWeight: '800' },
    ratingCount: { color: theme.textMuted, fontSize: 12 },
    muted: { color: theme.textMuted, fontSize: 14, marginBottom: spacing.md },
    reviewsBlock: { marginTop: spacing.lg },
  });
}
