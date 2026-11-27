import { useState } from 'react';
import { Linking, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { WebView } from 'react-native-webview';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, Card, ErrorState, LoadingState, Rating } from '@/components/ui';
import { QUERY_KEYS, SITE_URL } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { getReviewSummary, getReviews } from '@/lib/gistwheel';
import { formatDate, stripHtml } from '@/lib/html';
import { toggleBookmark } from '@/lib/storage';
import { getPostBySlug } from '@/lib/wp';
import { spacing, useAppTheme } from '@/theme';

export default function PostScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? '');
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const [bookmarked, setBookmarked] = useState(false);
  const [webHeight, setWebHeight] = useState(420);
  const styles = makeStyles(theme);
  const measureScript = `
    setTimeout(() => {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(String(Math.ceil(document.body.scrollHeight)));
      }
    }, 120);
    true;
  `;

  const postQuery = useQuery({
    queryKey: [QUERY_KEYS.post, slug],
    queryFn: ({ signal }) => getPostBySlug(slug, signal),
    enabled: Boolean(slug),
  });
  const post = postQuery.data ?? null;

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

  const title = stripHtml(post.title.rendered);
  const average = Number(summary.data?.display?.rating ?? summary.data?.aggregate?.average ?? 0);
  const count = Number(summary.data?.aggregate?.count ?? 0);

  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:${theme.text};background:${theme.surface};font-size:16px;line-height:1.6;margin:0;padding:4px 2px 24px;overflow-wrap:anywhere}
    img{max-width:100%;height:auto;border-radius:10px}figure{margin:16px 0}iframe{max-width:100%}
    h1,h2,h3,h4{line-height:1.3;margin:22px 0 10px}a{color:${theme.primary}}
    pre{overflow-x:auto;background:${theme.surfaceAlt};padding:12px;border-radius:8px}
    table{max-width:100%;border-collapse:collapse}td,th{border:1px solid ${theme.border};padding:6px}
    .screen-reader-text,.sharedaddy,.sd-sharing-enabled{display:none!important}
  </style></head><body>${post.content.rendered}</body></html>`;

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
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <View style={styles.headerActions}>
            <Pressable onPress={handleShare} hitSlop={8}>
              <Ionicons name="share-outline" size={22} color={theme.text} />
            </Pressable>
            <Pressable onPress={handleBookmark} hitSlop={8}>
              <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={22} color={theme.primary} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.meta}>{formatDate(post.date)}</Text>

        <WebView
          originWhitelist={['*']}
          source={{ html, baseUrl: SITE_URL }}
          style={[styles.webview, { height: webHeight }]}
          javaScriptEnabled
          domStorageEnabled={false}
          scrollEnabled={false}
          injectedJavaScript={measureScript}
          onMessage={(event) => {
            const height = Number(event.nativeEvent.data);
            if (height > 200) setWebHeight(Math.min(height + 24, 12000));
          }}
          onShouldStartLoadWithRequest={(event) => {
            if (event.navigationType !== 'click') return true;
            if (event.url.startsWith(SITE_URL)) {
              router.push({ pathname: '/web', params: { url: event.url } });
            } else {
              void Linking.openURL(event.url);
            }
            return false;
          }}
        />

        <Card>
          <Text style={styles.sectionTitle}>Community rating</Text>
          {count > 0 ? (
            <View style={styles.ratingRow}>
              <Rating value={average} size={20} />
              <Text style={styles.ratingValue}>{average.toFixed(1)}</Text>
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

        {reviews.data?.reviews?.length ? (
          <View>
            <Text style={styles.sectionTitle}>Recent reviews</Text>
            {reviews.data.reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </View>
        ) : null}

        <Button
          title="View full article on the website"
          variant="secondary"
          onPress={() => void Linking.openURL(post.link)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xxl },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md },
    headerActions: { flexDirection: 'row', gap: spacing.lg },
    title: { color: theme.text, fontSize: 24, fontWeight: '800', lineHeight: 31 },
    meta: { color: theme.textMuted, fontSize: 12, marginTop: spacing.sm, marginBottom: spacing.md },
    webview: { backgroundColor: theme.surface, minHeight: 400, flexGrow: 0 },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800', marginBottom: spacing.md },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    ratingValue: { color: theme.text, fontSize: 18, fontWeight: '800' },
    ratingCount: { color: theme.textMuted, fontSize: 12 },
    muted: { color: theme.textMuted, fontSize: 14, marginBottom: spacing.md },
  });
}
