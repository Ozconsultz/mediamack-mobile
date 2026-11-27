import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { excerptPreview, formatDate, stripHtml } from '@/lib/html';
import type { WPPost } from '@/lib/types';
import { useAppTheme, radius, spacing } from '@/theme';

interface Props {
  post: WPPost;
  bookmarked?: boolean;
  onToggleBookmark?: (id: number) => void;
}

export function PostCard({ post, bookmarked = false, onToggleBookmark }: Props) {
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
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name;

  const open = () => router.push({ pathname: '/post/[slug]', params: { slug: post.slug } });

  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}
      android_ripple={{ color: theme.surfaceAlt }}
    >
      {imageUrl ? (
        <Image source={imageUrl} style={styles.image} contentFit="cover" transition={180} />
      ) : null}
      <View style={styles.body}>
        {category ? <Text style={styles.category}>{category.toUpperCase()}</Text> : null}
        <Text style={styles.title} numberOfLines={3}>
          {title}
        </Text>
        <Text style={styles.excerpt} numberOfLines={2}>
          {excerptPreview(post.excerpt.rendered || post.content.rendered, 160)}
        </Text>
        <View style={styles.footer}>
          <Text style={styles.meta}>
            {[author?.name, formatDate(post.date)].filter(Boolean).join(' · ')}
          </Text>
          {onToggleBookmark ? (
            <Pressable
              onPress={() => onToggleBookmark(post.id)}
              hitSlop={8}
              style={styles.bookmark}
            >
              <Ionicons
                name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                size={21}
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
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
      marginBottom: spacing.md,
    },
    image: { width: '100%', height: 180, backgroundColor: theme.surfaceAlt },
    body: { padding: spacing.md },
    category: { color: theme.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    title: { color: theme.text, fontSize: 17, fontWeight: '800', marginTop: spacing.xs, lineHeight: 23 },
    excerpt: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
    meta: { color: theme.textMuted, fontSize: 12, flexShrink: 1 },
    bookmark: { padding: spacing.xs },
  });
}
