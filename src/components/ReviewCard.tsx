import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDate } from '@/lib/html';
import type { Review } from '@/lib/types';
import { useAppTheme, radius, spacing } from '@/theme';
import { Rating } from './ui';

export function ReviewCard({ review, authorName }: { review: Review; authorName?: string }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.author}>{authorName || review.author_name || 'Community member'}</Text>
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
    </View>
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
    avatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    author: { color: theme.text, fontWeight: '700', fontSize: 14 },
    date: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    title: { color: theme.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md },
    body: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
    tag: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
    tagText: { fontSize: 11, fontWeight: '600' },
  });
}
