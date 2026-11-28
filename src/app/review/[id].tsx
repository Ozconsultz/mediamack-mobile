import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { ArticleHtml } from '@/components/ArticleHtml';
import { Avatar } from '@/components/Avatar';
import { Button, Card, ErrorState, LoadingState, Rating } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl } from '@/lib/browser';
import { getReviewDetail, voteReview } from '@/lib/gistwheel';
import { formatDate } from '@/lib/html';
import { getPostById } from '@/lib/wp';
import { radius, spacing, useAppTheme } from '@/theme';

export default function ReviewDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const [voting, setVoting] = useState(false);
  const styles = makeStyles(theme);

  const query = useQuery({
    queryKey: [QUERY_KEYS.reviewDetail, id],
    queryFn: ({ signal }) => getReviewDetail(id, signal),
    enabled: id > 0,
  });
  const review = query.data?.review;
  const aggregate = query.data?.aggregate;
  const targetPost = query.data?.targetPost;

  const fallbackPost = useQuery({
    queryKey: [QUERY_KEYS.post, review?.target_post_id ?? 0],
    queryFn: ({ signal }) => getPostById(review!.target_post_id, signal),
    enabled: Boolean(review?.target_post_id) && !targetPost,
  });

  if (query.isPending) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingState label="Loading full review…" />
      </SafeAreaView>
    );
  }
  if (query.isError || !review) {
    return (
      <SafeAreaView style={styles.safe}>
        <ErrorState
          message={query.error instanceof Error ? query.error.message : 'Review not found.'}
          onRetry={() => query.refetch()}
        />
      </SafeAreaView>
    );
  }

  const criteria = review.criteria ?? [];
  const average = Number(aggregate?.average ?? 0);
  const count = Number(aggregate?.count ?? 0);
  const permalink = review.permalink || targetPost?.permalink || fallbackPost.data?.link || '';
  const reviewedTitle = targetPost?.title || stripTitle(fallbackPost.data?.title.rendered ?? '');
  const reviewedSlug = targetPost?.slug || fallbackPost.data?.slug;
  const editorialContent = targetPost?.contentHtml || '';

  const helpful = async () => {
    if (!user) {
      router.push(`/login?next=/review/${id}`);
      return;
    }
    setVoting(true);
    try {
      await voteReview(id, 'up');
      Alert.alert('Thanks', 'Your helpful vote was recorded.');
      await query.refetch();
    } catch (error) {
      Alert.alert('Could not vote', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setVoting(false);
    }
  };

  const share = () => {
    const title = review.review_title || reviewedTitle || 'Community review';
    void Share.share({ message: permalink ? `${title}\n${permalink}` : title, url: permalink || undefined });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppHeader
          title="Full review"
          subtitle="Detailed ratings and experience"
          showBack
          actions={
            <Pressable onPress={share} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share review">
              <Ionicons name="share-outline" size={21} color={theme.text} />
            </Pressable>
          }
        />

        {targetPost?.imageUrl ? (
          <Image source={targetPost.imageUrl} style={styles.hero} contentFit="cover" />
        ) : null}

        <Card>
          <View style={styles.header}>
            <Avatar name={review.author_name || 'Member'} uri={review.author_avatar} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.author}>{review.author_name || 'Community member'}</Text>
              <Text style={styles.muted}>
                {formatDate(review.created_at)}
                {review.updated_at && review.updated_at !== review.created_at
                  ? ` · updated ${formatDate(review.updated_at)}`
                  : ''}
              </Text>
            </View>
            <Rating value={review.rating} size={15} />
          </View>

          {reviewedTitle ? <Text style={styles.reviewedItem}>Reviewing: {reviewedTitle}</Text> : null}
          {review.review_title ? <Text style={styles.title}>{review.review_title}</Text> : null}
          {review.review_body ? <Text style={styles.body}>{review.review_body}</Text> : null}

          {review.verified_purchase ? (
            <View style={styles.badgeRow}>
              <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
              <Text style={styles.badgeText}>Verified experience</Text>
            </View>
          ) : null}
          {review.location ? <Text style={styles.muted}>Location: {review.location}</Text> : null}
          {review.trust_level ? <Text style={styles.muted}>Trust level: {review.trust_level}</Text> : null}
          {review.source ? <Text style={styles.source}>{review.source}</Text> : null}
        </Card>

        {editorialContent ? (
          <Card>
            <Text style={styles.sectionTitle}>Editorial verdict</Text>
            <ArticleHtml html={editorialContent} />
          </Card>
        ) : null}

        {criteria.length > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Feature ratings</Text>
            {criteria.map((criterion, index) => {
              const score = Number(criterion.score ?? 0);
              const max = Number(criterion.weight ?? 5) || 5;
              return (
                <View key={`${criterion.key}-${index}`} style={styles.criterion}>
                  <View style={styles.criterionTop}>
                    <Text style={styles.criterionLabel}>{criterion.label || criterion.key}</Text>
                    <Text style={styles.criterionScore}>{score}/{max}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.max(0, Math.min(100, (score / max) * 100))}%` },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </Card>
        ) : null}

        {review.pros?.length || review.cons?.length ? (
          <Card>
            <Text style={styles.sectionTitle}>Highlights</Text>
            {review.pros?.map((pro, index) => (
              <View key={`pro-${index}`} style={styles.highlightRow}>
                <Ionicons name="add-circle-outline" size={17} color="#1E7A50" />
                <Text style={styles.highlightText}>{pro}</Text>
              </View>
            ))}
            {review.cons?.map((con, index) => (
              <View key={`con-${index}`} style={styles.highlightRow}>
                <Ionicons name="remove-circle-outline" size={17} color="#B13A3A" />
                <Text style={styles.highlightText}>{con}</Text>
              </View>
            ))}
          </Card>
        ) : null}

        {review.media && review.media.length > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Photos</Text>
            <View style={styles.mediaRow}>
              {review.media
                .filter((media) => Boolean(media?.url))
                .map((media) => (
                  <Image key={media.id || media.url} source={media.url} style={styles.media} contentFit="cover" />
                ))}
            </View>
          </Card>
        ) : null}

        {count > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Community aggregate</Text>
            <View style={styles.ratingRow}>
              <Rating value={average} size={18} />
              <Text style={styles.aggregate}>{average.toFixed(1)}</Text>
              <Text style={styles.muted}>from {count} review{count === 1 ? '' : 's'}</Text>
            </View>
          </Card>
        ) : null}

        {reviewedSlug ? (
          <Button
            title={`Open reviewed item: ${reviewedTitle.slice(0, 70)}`}
            variant="secondary"
            onPress={() => router.push({ pathname: '/post/[slug]', params: { slug: reviewedSlug } })}
          />
        ) : null}

        {permalink ? (
          <Button
            title="Read the full review on the website"
            variant="secondary"
            onPress={() => void openExternalUrl(permalink)}
          />
        ) : null}

        <Button
          title={voting ? 'Recording vote…' : `Helpful (${review.helpful_count ?? 0})`}
          variant="secondary"
          loading={voting}
          onPress={() => void helpful()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function stripTitle(value: string): string {
  return value.replace(/<[^>]*>/g, '').slice(0, 70);
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xxl },
    hero: { width: '100%', height: 190, borderRadius: radius.lg, backgroundColor: theme.surfaceAlt },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    author: { color: theme.text, fontWeight: '800', fontSize: 15 },
    reviewedItem: { color: theme.primary, fontSize: 12, fontWeight: '700', marginTop: spacing.md },
    title: { color: theme.text, fontSize: 20, fontWeight: '800', marginTop: spacing.md },
    body: { color: theme.text, fontSize: 14, lineHeight: 21, marginTop: spacing.sm },
    muted: { color: theme.textMuted, fontSize: 12, marginTop: 4 },
    source: { color: theme.textMuted, fontSize: 10, fontWeight: '800', textTransform: 'uppercase', marginTop: spacing.sm },
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.md },
    badgeText: { color: theme.primary, fontSize: 12, fontWeight: '700' },
    sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.md },
    criterion: { marginBottom: spacing.md },
    criterionTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    criterionLabel: { color: theme.text, fontSize: 13, fontWeight: '600' },
    criterionScore: { color: theme.textMuted, fontSize: 12 },
    barTrack: { height: 7, borderRadius: radius.pill, backgroundColor: theme.surfaceAlt, overflow: 'hidden' },
    barFill: { height: '100%', backgroundColor: theme.primary, borderRadius: radius.pill },
    highlightRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: spacing.sm },
    highlightText: { color: theme.text, fontSize: 13, flex: 1 },
    mediaRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
    media: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: theme.surfaceAlt },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    aggregate: { color: theme.text, fontSize: 18, fontWeight: '800' },
  });
}
