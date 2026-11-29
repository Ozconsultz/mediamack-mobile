import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { excerptPreview, formatDate, stripHtml } from '@/lib/html';
import type { WPPost } from '@/lib/types';
import { useAppTheme, radius, spacing } from '@/theme';

interface Props {
  post: WPPost;
  bookmarked?: boolean;
  featured?: boolean;
  onToggleBookmark?: (id: number) => void;
}

export function PostCard({ post, bookmarked = false, featured = false, onToggleBookmark }: Props) {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);

  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const imageUrl =
    media?.media_details?.sizes?.medium_large?.source_url ??
    media?.media_details?.sizes?.medium?.source_url ??
    media?.source_url ??
    post.yoast_head_json?.og_image?.[0]?.url;
  const author = Array.isArray(post._embedded?.['wp:author']) ? post._embedded['wp:author'][0] : undefined;
  const title = stripHtml(post.title.rendered);
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? 'Review';
  const plainContent = stripHtml(post.content.rendered || post.excerpt.rendered);
  const readMinutes = Math.max(1, Math.ceil(plainContent.length / 1000));

  const open = () => router.push({ pathname: '/post/[slug]', params: { slug: post.slug } });

  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [
        styles.card,
        featured && styles.featuredCard,
        { opacity: pressed ? 0.9 : 1 },
      ]}
      android_ripple={{ color: theme.surfaceAlt }}
    >
      {imageUrl ? (
        <View style={styles.imageWrap}>
          <Image
            source={imageUrl}
            style={[styles.image, featured && styles.featuredImage]}
            contentFit="cover"
            transition={180}
          />
          <View style={styles.badge}>
            <Text style={styles.badgeText} numberOfLines={1}>
              {category.toUpperCase()}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.body}>
        {!imageUrl ? <Text style={styles.category}>{category.toUpperCase()}</Text> : null}
        <Text style={[styles.title, featured && styles.featuredTitle]} numberOfLines={featured ? 4 : 3}>
          {title}
        </Text>
        <Text style={styles.excerpt} numberOfLines={featured ? 3 : 2}>
          {excerptPreview(post.excerpt.rendered || post.content.rendered, featured ? 220 : 150)}
        </Text>
        <View style={styles.footer}>
          <View style={styles.metaBlock}>
            <Text style={styles.meta} numberOfLines={1}>
              {[author?.name, formatDate(post.date)].filter(Boolean).join(' Â· ') || 'Mediamack'}
            </Text>
            <Text style={styles.readTime}>{readMinutes} min read</Text>
          </View>
          {onToggleBookmark ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                onToggleBookmark(post.id);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={bookmarked ? 'Remove bookmark' : 'Bookmark article'}
              style={styles.bookmark}
            >
              <Ionicons
                name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                size={19}
                color={bookmarked ? theme.primary : theme.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
      marginBottom: spacing.md,
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    featuredCard: {
      borderColor: theme.primary,
    },
    imageWrap: {
      position: 'relative',
      backgroundColor: theme.surfaceAlt,
    },
    image: { width: '100%', height: 172 },
    featuredImage: { height: 220 },
    badge: {
      position: 'absolute',
      left: spacing.md,
      bottom: spacing.md,
      backgroundColor: 'rgba(17, 24, 39, 0.82)',
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.pill,
      maxWidth: '75%',
    },
    badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
    body: { padding: spacing.md },
    category: { color: theme.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    title: { color: theme.text, fontSize: 17, fontWeight: '800', marginTop: spacing.xs, lineHeight: 23 },
    featuredTitle: { fontSize: 20, lineHeight: 27, marginTop: spacing.sm },
    excerpt: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.md,
      gap: spacing.sm,
    },
    metaBlock: { flexShrink: 1, gap: 2 },
    meta: { color: theme.textMuted, fontSize: 12 },
    readTime: { color: theme.community, fontSize: 11, fontWeight: '700' },
    bookmark: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.surfaceAlt,
    },
  });
}
