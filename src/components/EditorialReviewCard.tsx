import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { asArray } from '@/lib/guards';
import { formatDate } from '@/lib/html';
import type { EditorialReviewItem } from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';
/* rating stars omitted for compact parity display */

export function EditorialReviewCard({
  item,
  onPress,
}: {
  item: EditorialReviewItem;
  onPress?: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const editorialMax = Number(item.editorialMax ?? 5) || 5;
  const editorialScore = Number(item.editorialScore ?? item.rating ?? item.aggregate?.average ?? 0);
  const community = item.communityScore;
  const communityMax = Number(community?.max ?? item.aggregate?.max ?? 5) || 5;
  const communityScore = Number(community?.score ?? item.aggregate?.average ?? 0);
  const communityCount = Number(community?.count ?? item.aggregate?.count ?? 0);
  const atAGlanceCount = asArray(item.atAGlance).length;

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
          <View style={styles.scores}>
            {editorialScore > 0 ? (
              <View style={styles.scorePill}>
                <Text style={styles.scoreLabel}>Editorial</Text>
                <Text style={styles.scoreValue}>{editorialScore.toFixed(1)}/{editorialMax}</Text>
              </View>
            ) : null}
            {communityScore > 0 || communityCount > 0 ? (
              <View style={styles.scorePill}>
                <Text style={styles.scoreLabel}>Community</Text>
                <Text style={styles.scoreValue}>{communityScore.toFixed(1)}/{communityMax}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.openRow}>
            <Text style={styles.open}>Read</Text>
            <Ionicons name="arrow-forward" size={14} color={theme.primary} />
          </View>
        </View>
        {atAGlanceCount > 0 || item.authorVerification?.verified ? (
          <View style={styles.badges}>
            {item.authorVerification?.verified ? <Text style={styles.badge}>Verified</Text> : null}
            {atAGlanceCount > 0 ? <Text style={styles.badge}>At a glance</Text> : null}
          </View>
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
    scores: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap', flex: 1 },
    scorePill: { backgroundColor: theme.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4, flexDirection: 'row', gap: 4, alignItems: 'center' },
    scoreLabel: { color: theme.textMuted, fontSize: 10, fontWeight: '700' },
    scoreValue: { color: theme.text, fontSize: 10, fontWeight: '800' },
    openRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    open: { color: theme.primary, fontSize: 12, fontWeight: '800' },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
    badge: { backgroundColor: theme.surfaceAlt, color: theme.textMuted, fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
  });
}