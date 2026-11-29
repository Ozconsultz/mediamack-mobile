import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import {
  AtAGlanceCard,
  AuthorVerificationCard,
  EditorialBreakdownCard,
  FaqCard,
  ProsConsCard,
  RequestedByCard,
  ReviewLinksCard,
  ReviewScoreSummary,
  ViewerActionsCard,
  scoreMax,
} from '@/components/ReviewParity';
import { Button, Card, ErrorState, LoadingState, Rating } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl } from '@/lib/browser';
import { getReviewDetail, voteReview } from '@/lib/gistwheel';
import { asArray } from '@/lib/guards';
import { formatDate } from '@/lib/html';
import { getPostById } from '@/lib/wp';
import type {
  ReviewCriterion,
  ReviewEditorialBreakdownItem,
  ReviewViewerState,
} from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';

export default function ReviewDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id ?? 0);
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const [voting, setVoting] = useState(false);
  const [viewerState, setViewerState] = useState<ReviewViewerState | undefined>(undefined);
  const styles = makeStyles(theme);

  const query = useQuery({
    queryKey: [QUERY_KEYS.reviewDetail, id],
    queryFn: ({ signal }) => getReviewDetail(id, signal),
    enabled: id > 0,
  });
  const detail = query.data;
  const review = detail?.review;
  const aggregate = detail?.aggregate;
  const targetPost = detail?.targetPost;
  const editorial = detail?.editorial ?? review?.editorial;
  const atAGlance = detail?.atAGlance ?? review?.atAGlance;
  const faq = detail?.faq ?? review?.faq;
  const community = detail?.community ?? review?.community;
  const authorVerification = detail?.authorVerification ?? review?.authorVerification;
  const requestedBy = detail?.requestedBy ?? review?.requestedBy;
  const reviewForm = detail?.reviewForm ?? review?.reviewForm;

  useEffect(() => {
    setViewerState(detail?.viewerState ?? review?.viewerState);
  }, [detail?.viewerState, review?.viewerState]);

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

  const aggregateMax = scoreMax(aggregate?.max ?? community?.max, 5);
  const average = Number(community?.score ?? aggregate?.average ?? 0);
  const count = Number(community?.count ?? aggregate?.count ?? 0);
  const criteria = asArray<ReviewCriterion>(review?.criteria);
  const targetPostId = targetPost?.id ?? review.target_post_id;
  const permalink = review.permalink || targetPost?.permalink || fallbackPost.data?.link || '';
  const reviewedTitle = targetPost?.title || stripTitle(fallbackPost.data?.title.rendered ?? '');
  const reviewedSlug = targetPost?.slug || fallbackPost.data?.slug;
  const editorialSummary = editorial?.summary || editorial?.verdict;
  const editorialBreakdown = asArray<ReviewEditorialBreakdownItem>(editorial?.breakdown);
  const media = asArray<{ id?: number; url?: string }>(review?.media).filter((item) => Boolean(item?.url));
  const prosCons = editorial?.prosCons;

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

  const writeReview = () => {
    if (!targetPostId) return;
    const next = `/review/new?postId=${targetPostId}&postTitle=${encodeURIComponent(reviewedTitle || 'Item')}`;
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    router.push(next as never);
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
          {review.proof_url ? <Text style={styles.muted}>Proof: {review.proof_url}</Text> : null}
          {review.trust_level ? <Text style={styles.muted}>Trust level: {review.trust_level}</Text> : null}
          {review.source ? <Text style={styles.source}>{review.source}</Text> : null}
        </Card>

        <ReviewScoreSummary
          editorial={editorial}
          community={community}
          aggregateMax={aggregateMax}
          aggregateAverage={Number(aggregate?.average ?? 0)}
          aggregateCount={Number(aggregate?.count ?? 0)}
        />

        {editorialSummary ? (
          <Card>
            <Text style={styles.sectionTitle}>Editorial summary</Text>
            <Text style={styles.body}>{editorialSummary}</Text>
          </Card>
        ) : null}

        <AtAGlanceCard items={atAGlance} />
        <EditorialBreakdownCard breakdown={editorialBreakdown} defaultMax={scoreMax(editorial?.max, 5)} />

        {criteria.length > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Community ratings</Text>
            {criteria.map((criterion, index) => {
              const score = Number(criterion.score ?? 0);
              const criterionFormMax = reviewForm?.criteria?.find((item) => item.key === criterion.key)?.max;
              const max = scoreMax(criterion.max ?? criterionFormMax ?? aggregateMax, 5);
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

        <ProsConsCard prosCons={prosCons} fallbackPros={review.pros} fallbackCons={review.cons} />
        <ReviewLinksCard links={editorial?.links} />
        <FaqCard items={faq} />

        {count > 0 || average > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Community aggregate</Text>
            <View style={styles.ratingRow}>
              <Rating value={(average / aggregateMax) * 5} size={18} />
              <Text style={styles.aggregate}>{average.toFixed(1)}/{aggregateMax}</Text>
              <Text style={styles.muted}>from {count} review{count === 1 ? '' : 's'}</Text>
            </View>
          </Card>
        ) : null}

        <AuthorVerificationCard verification={authorVerification} />
        <RequestedByCard requestedBy={requestedBy} />
        <ViewerActionsCard
          viewerState={viewerState}
          followTargetType="item"
          followTargetId={targetPostId}
          reportTargetType={targetPostId ? 'post' : 'review'}
          reportTargetId={targetPostId ?? id}
          canInteract={Boolean(user)}
          onStateChange={setViewerState}
        />

        {media.length > 0 ? (
          <Card>
            <Text style={styles.sectionTitle}>Photos</Text>
            <View style={styles.mediaRow}>
              {media.map((item) => (
                <Image key={item.id || item.url} source={item.url} style={styles.media} contentFit="cover" />
              ))}
            </View>
          </Card>
        ) : null}

        {targetPostId ? (
          <Button
            title="Write a review"
            onPress={writeReview}
          />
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
    mediaRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
    media: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: theme.surfaceAlt },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    aggregate: { color: theme.text, fontSize: 18, fontWeight: '800' },
  });
}