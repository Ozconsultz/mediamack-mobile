import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { formatDate } from '@/lib/html';
import type { EditorialReviewItem } from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';
import { Rating } from './ui';

export function EditorialReviewCard({
  item,
  onPress,
}: {
  item: EditorialReviewItem;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const rating = Number(item.rating ?? item.aggregate?.average ?? 0);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, onPress && pressed ? { opacity: 0.88 } : null]}
      android_ripple={onPress ? { color: theme.surfaceAlt } : undefined}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {item.imageUrl ? (
        <Image source={item.imageUrl} style={styles.image} contentFit="cover" transition={180} />
      ) : null}
      <View style={styles.body}>
        <View style={styles.metaRow}>
          <Text style={styles.eyebrow}>EDITORIAL REVIEW</Text>
          {item.date ? <Text style={styles.date}>{formatDate(item.date)}</Text> : null}
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        {item.excerpt ? (
          <Text style={styles.excerpt} numberOfLines={3}>
            {item.excerpt}
          </Text>
        ) : null}
        <View style={styles.footer}>
          <View style={styles.ratingRow}>
            <Rating value={rating} size={13} />
            {rating > 0 ? <Text style={styles.ratingText}>{rating.toFixed(1)}</Text> : null}
            {Number(item.aggregate?.count ?? 0) > 0 ? (
              <Text style={styles.countText}>({item.aggregate?.count})</Text>
            ) : null}
          </View>
          <View style={styles.openRow}>
            <Text style={styles.open}>Read full review</Text>
            <Ionicons name="arrow-forward" size={14} color={theme.primary} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      overflow: 'hidden',
      marginBottom: spacing.md,
    },
    image: { width: '100%', height: 150, backgroundColor: theme.surfaceAlt },
    body: { padding: spacing.md },
    metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    eyebrow: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
    date: { color: theme.textMuted, fontSize: 11 },
    title: { color: theme.text, fontSize: 16, fontWeight: '800', lineHeight: 22, marginTop: spacing.xs },
    excerpt: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    ratingText: { color: theme.text, fontSize: 12, fontWeight: '800' },
    countText: { color: theme.textMuted, fontSize: 11 },
    openRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    open: { color: theme.primary, fontSize: 12, fontWeight: '800' },
  });
}
