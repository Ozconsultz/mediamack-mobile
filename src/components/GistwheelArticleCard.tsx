import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { excerptPreview, formatDate, stripHtml } from '@/lib/html';
import type { WPPost } from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';

export function GistwheelArticleCard({ post }: { post: WPPost }) {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const imageUrl =
    media?.media_details?.sizes?.medium_large?.source_url ??
    media?.media_details?.sizes?.medium?.source_url ??
    media?.source_url ??
    post.yoast_head_json?.og_image?.[0]?.url;
  const category = post._embedded?.['wp:term']?.[0]?.[0]?.name ?? 'Gistwheel';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/gistwheel/article/[id]', params: { id: String(post.id) } })}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}
      android_ripple={{ color: theme.surfaceAlt }}
    >
      {imageUrl ? (
        <Image source={imageUrl} style={styles.image} contentFit="cover" transition={180} />
      ) : null}
      <View style={styles.body}>
        <View style={styles.badge}>
          <Text style={styles.badgeText} numberOfLines={1}>{category.toUpperCase()}</Text>
        </View>
        <Text style={styles.title} numberOfLines={3}>{stripHtml(post.title.rendered)}</Text>
        <Text style={styles.excerpt} numberOfLines={2}>
          {excerptPreview(post.excerpt.rendered || post.content.rendered, 130)}
        </Text>
        <View style={styles.footer}>
          <Text style={styles.meta}>{formatDate(post.date)}</Text>
          <Ionicons name="arrow-forward" size={15} color={theme.primary} />
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    card: {
      width: 260,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      overflow: 'hidden',
      marginRight: spacing.md,
    },
    image: { width: '100%', height: 120, backgroundColor: theme.surfaceAlt },
    body: { padding: spacing.md },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 4,
      marginBottom: spacing.xs,
    },
    badgeText: { color: theme.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    title: { color: theme.text, fontSize: 15, fontWeight: '800', lineHeight: 20 },
    excerpt: { color: theme.textMuted, fontSize: 12, lineHeight: 17, marginTop: spacing.xs },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
    meta: { color: theme.textMuted, fontSize: 11 },
  });
}
