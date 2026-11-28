import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, Card, ErrorState, LoadingState, Rating } from '@/components/ui';
import { QUERY_KEYS, SITE_URL } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { getReviewSummary, getReviews } from '@/lib/gistwheel';
import { formatDate, stripHtml } from '@/lib/html';
import { getBookmarks, toggleBookmark } from '@/lib/storage';
import { getPostBySlug } from '@/lib/wp';
import { radius, spacing, useAppTheme } from '@/theme';

const measureScript = `
(function () {
  function measure() {
    var docEl = document.documentElement;
    var body = document.body;
    var height = Math.max(docEl ? docEl.scrollHeight : 0, body ? body.scrollHeight : 0);
    if (height < 100) height = 420;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'article-height', height: Math.ceil(height) }));
    }
  }
  if (window.__mediamackMeasureReady) {
    measure();
    return true;
  }
  window.__mediamackMeasureReady = true;
  window.__mediamackMeasure = measure;
  var schedule = function () {
    clearTimeout(window.__mediamackMeasureTimer);
    window.__mediamackMeasureTimer = setTimeout(measure, 60);
  };
  window.addEventListener('load', schedule, false);
  window.addEventListener('resize', schedule, false);
  window.addEventListener('orientationchange', schedule, false);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(schedule).catch(function () {});
  }
  if (window.ResizeObserver) {
    try { new ResizeObserver(schedule).observe(document.documentElement); } catch (e) {}
  }
  if (window.MutationObserver) {
    try {
      new MutationObserver(schedule).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    } catch (e) {}
  }
  Array.prototype.forEach.call(document.images || [], function (img) {
    if (!img.complete) {
      img.addEventListener('load', schedule);
      img.addEventListener('error', schedule);
    }
  });
  schedule();
  true;
})();
`;

export default function PostScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = String(params.slug ?? '');
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const webviewRef = useRef<any>(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [webHeight, setWebHeight] = useState(420);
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

  const title = stripHtml(post.title.rendered);
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? 'Review';
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const heroImage =
    media?.media_details?.sizes?.medium_large?.source_url ??
    media?.source_url ??
    post.yoast_head_json?.og_image?.[0]?.url;
  const readMinutes = Math.max(1, Math.ceil(stripHtml(post.content.rendered).length / 1000));
  const average = Number(summary.data?.display?.rating ?? summary.data?.aggregate?.average ?? 0);
  const count = Number(summary.data?.aggregate?.count ?? 0);
  const articleHtml = post.content.rendered.replace(/<script[\s\S]*?<\/script>/gi, '');

  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>
    html{-webkit-text-size-adjust:100%}
    body{margin:0;padding:0;color:${theme.text};background:${theme.surface};font-size:16px;line-height:1.68;overflow-wrap:anywhere}
    .article-content>*:first-child{margin-top:0}
    p{margin:0 0 16px}
    h1,h2,h3,h4,h5,h6{line-height:1.3;margin:24px 0 10px;color:${theme.text}}
    h2{font-size:21px}h3{font-size:18px}h4{font-size:16px}
    a{color:${theme.community};text-decoration:none}
    img{max-width:100%;height:auto;display:block;margin:18px auto;border-radius:12px}
    figure{margin:18px 0}figcaption{font-size:12px;color:${theme.textMuted};text-align:center;margin-top:6px}
    blockquote{margin:18px 0;padding:12px 16px;border-left:4px solid ${theme.primary};background:${theme.surfaceAlt};border-radius:0 10px 10px 0}
    ul,ol{padding-left:22px;margin:0 0 16px}li{margin-bottom:6px}
    pre{overflow-x:auto;background:${theme.surfaceAlt};padding:12px;border-radius:10px}
    code{background:${theme.surfaceAlt};padding:2px 5px;border-radius:5px}
    table{max-width:100%;width:100%;border-collapse:collapse;margin:16px 0}
    th,td{border:1px solid ${theme.border};padding:8px;text-align:left}
    .wp-caption,.sharedaddy,.sd-sharing-enabled,.jp-relatedposts,.wpdm-download-link{display:none!important}
  </style></head><body><article class="article-content">${articleHtml}</article></body></html>`;

  const handleMessage = (event: WebViewMessageEvent) => {
    const raw = String(event.nativeEvent.data ?? '');
    let height = Number.NaN;
    try {
      const parsed = JSON.parse(raw) as { type?: string; height?: number };
      if (parsed.type === 'article-height' || typeof parsed.height === 'number') {
        height = Number(parsed.height);
      }
    } catch {
      height = Number(raw);
    }
    if (Number.isFinite(height) && height > 100) {
      setWebHeight(Math.min(Math.max(Math.ceil(height) + 32, 320), 20000));
    }
  };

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
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <View style={styles.headerActions}>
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
          </View>
        </View>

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
          <WebView
            ref={webviewRef}
            originWhitelist={['*']}
            source={{ html, baseUrl: SITE_URL }}
            style={[styles.webview, { height: webHeight }]}
            javaScriptEnabled
            domStorageEnabled={false}
            scrollEnabled={false}
            allowsInlineMediaPlayback
            injectedJavaScript={measureScript}
            onLoadEnd={() => webviewRef.current?.injectJavaScript(measureScript)}
            onMessage={handleMessage}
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
        </View>

        <Card style={styles.ratingCard}>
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
          <View style={styles.reviewsBlock}>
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
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.md,
    },
    headerActions: { flexDirection: 'row', gap: spacing.lg },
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
    webview: { width: '100%', backgroundColor: theme.surface, minHeight: 320, flexGrow: 0 },
    ratingCard: { marginTop: spacing.lg },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800', marginBottom: spacing.md },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    ratingValue: { color: theme.text, fontSize: 18, fontWeight: '800' },
    ratingCount: { color: theme.textMuted, fontSize: 12 },
    muted: { color: theme.textMuted, fontSize: 14, marginBottom: spacing.md },
    reviewsBlock: { marginTop: spacing.lg },
  });
}
