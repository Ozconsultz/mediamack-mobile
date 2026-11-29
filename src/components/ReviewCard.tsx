import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { asArray } from '@/lib/guards';
import { formatDate } from '@/lib/html';
import type { Review, ReviewCriterion } from '@/lib/types';
import { useAppTheme, radius, spacing } from '@/theme';
import { Avatar } from './Avatar';
import { Rating } from './ui';

export function ReviewCard({
  review,
  authorName,
  authorAvatar,
  onPress,
  maxRating,
}: {
  review: Review;
  authorName?: string;
  authorAvatar?: string;
  onPress?: () => void;
  maxRating?: number;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const [expanded, setExpanded] = useState(false);
  const name = authorName || review.author_name || 'Community member';
  const body = typeof review.review_body === 'string' ? review.review_body : '';
  const pros = asArray<string>(review.pros);
  const cons = asArray<string>(review.cons);
  const criteria = asArray<ReviewCriterion>(review.criteria);
  const media = asArray<{ id?: number; url?: string }>(review.media).filter((entry) => Boolean(entry?.url));
  const max = Number(maxRating ?? review.community?.max ?? 5) || 5;
  const rating = Number(review.rating ?? 0);
  const hasEditorial = Boolean(
    review.editorial?.summary || review.editorial?.score || asArray(review.editorial?.breakdown).length,
  );
  const hasAtAGlance = asArray(review.atAGlance).length > 0;
  const hasFaq = asArray(review.faq).length > 0;
  const verified = Boolean(review.authorVerification?.verified);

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
        <View style={styles.headerBody}>
          <View style={styles.nameRow}>
            <Text style={styles.author} numberOfLines={1}>
              {name}
            </Text>
            {review.verified_purchase ? (
              <Ionicons name="checkmark-circle" size={14} color={theme.primary} />
            ) : null}
            {verified ? (
              <Ionicons name="shield-checkmark" size={14} color={theme.primary} />
            ) : null}
          </View>
          <Text style={styles.date}>
            {formatDate(review.created_at)}
            {review.location ? ` · ${review.location}` : ''}
          </Text>
        </View>
        <View style={styles.ratingWrap}>
          <Rating value={(rating / max) * 5} size={14} />
          <Text style={styles.ratingText}>{rating.toFixed(1)}/{max}</Text>
        </View>
      </View>

      {review.review_title ? <Text style={styles.title}>{review.review_title}</Text> : null}
      {body ? (
        <>
          <Text style={styles.body} numberOfLines={expanded ? undefined : 4}>
            {body}
          </Text>
          {body.length > 180 ? (
            <Pressable onPress={() => setExpanded((value) => !value)} hitSlop={8}>
              <Text style={styles.more}>{expanded ? 'Show less' : 'Read full review'}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {pros.length > 0 || cons.length > 0 ? (
        <View style={styles.tags}>
          {pros.slice(0, 2).map((pro, index) => (
            <View key={`pro-${index}-${pro}`} style={[styles.tag, styles.proTag]}>
              <Text style={[styles.tagText, styles.proText]}>+ {pro}</Text>
            </View>
          ))}
          {cons.slice(0, 1).map((con, index) => (
            <View key={`con-${index}-${con}`} style={[styles.tag, styles.conTag]}>
              <Text style={[styles.tagText, styles.conText]}>− {con}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {hasEditorial || hasAtAGlance || hasFaq || criteria.length > 0 ? (
        <View style={styles.badges}>
          {hasEditorial ? <Text style={styles.badge}>Editorial</Text> : null}
          {criteria.length > 0 ? <Text style={styles.badge}>{criteria.length} criteria</Text> : null}
          {hasAtAGlance ? <Text style={styles.badge}>At a glance</Text> : null}
          {hasFaq ? <Text style={styles.badge}>FAQ</Text> : null}
        </View>
      ) : null}

      {media.length > 0 ? (
        <View style={styles.mediaRow}>
          {media.slice(0, 3).map((entry) => (
            <Image key={entry.id || entry.url} source={entry.url} style={styles.media} contentFit="cover" />
          ))}
          {media.length > 3 ? <Text style={styles.mediaMore}>+{media.length - 3}</Text> : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <Text style={styles.source}>{review.source || 'native'}</Text>
        {Number(review.helpful_count ?? 0) > 0 ? (
          <Text style={styles.helpful}>Helpful ({review.helpful_count})</Text>
        ) : null}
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
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    headerBody: { flex: 1 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    author: { color: theme.text, fontWeight: '700', fontSize: 14 },
    date: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    ratingWrap: { alignItems: 'flex-end', gap: 2 },
    ratingText: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
    title: { color: theme.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md },
    body: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.xs },
    more: { color: theme.primary, fontSize: 12, fontWeight: '700', marginTop: 5 },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
    tag: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, maxWidth: '100%' },
    proTag: { backgroundColor: '#E7F6EE' },
    conTag: { backgroundColor: '#FDECEC' },
    tagText: { fontSize: 11, fontWeight: '600' },
    proText: { color: '#1E7A50' },
    conText: { color: '#B13A3A' },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
    badge: { backgroundColor: theme.surfaceAlt, color: theme.textMuted, fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
    mediaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
    media: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: theme.surfaceAlt },
    mediaMore: { color: theme.textMuted, fontSize: 11, fontWeight: '700' },
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
    },
    source: { color: theme.textMuted, fontSize: 10, textTransform: 'uppercase', fontWeight: '800' },
    helpful: { color: theme.textMuted, fontSize: 10 },
  });
}