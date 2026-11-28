import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDate } from '@/lib/html';
import type { Review } from '@/lib/types';
import { useAppTheme, radius, spacing } from '@/theme';
import { Avatar } from './Avatar';
import { Rating } from './ui';

export function ReviewCard({
  review,
  authorName,
  authorAvatar,
  onPress,
}: {
  review: Review;
  authorName?: string;
  authorAvatar?: string;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const name = authorName || review.author_name || 'Community member';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, onPress && pressed ? { opacity: 0.88 } : null]}
      android_ripple={onPress ? { color: theme.surfaceAlt } : undefined}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      <View style={styles.header}>
        <Avatar name={name} uri={authorAvatar || review.author_avatar} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={styles.author}>{name}</Text>
          <Text style={styles.date}>{formatDate(review.created_at)}</Text>
        </View>
        <Rating value={review.rating} size={14} />
      </View>
      {review.review_title ? <Text style={styles.title}>{review.review_title}</Text> : null}
      {review.review_body ? (
        <Text style={styles.body} numberOfLines={4}>
          {review.review_body}
        </Text>
      ) : null}
      {(review.pros?.length || review.cons?.length) ? (
        <View style={styles.tags}>
          {review.pros?.slice(0, 2).map((pro) => (
            <View key={`pro-${pro}`} style={[styles.tag, { backgroundColor: '#E7F6EE' }]}>
              <Text style={[styles.tagText, { color: '#1E7A50' }]}>+ {pro}</Text>
            </View>
          ))}
          {review.cons?.slice(0, 1).map((con) => (
            <View key={`con-${con}`} style={[styles.tag, { backgroundColor: '#FDECEC' }]}>
              <Text style={[styles.tagText, { color: '#B13A3A' }]}>− {con}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    author: { color: theme.text, fontWeight: '700', fontSize: 14 },
    date: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    title: { color: theme.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md },
    body: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
    tag: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
    tagText: { fontSize: 11, fontWeight: '600' },
  });
}
