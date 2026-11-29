import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { openExternalUrl } from '@/lib/browser';
import { followTarget, submitReport } from '@/lib/gistwheel';
import { asArray, asText } from '@/lib/guards';
import type {
  ReviewAtAGlanceItem,
  ReviewAuthorVerificationMethod,
  ReviewAuthorVerification,
  ReviewCommunityScore,
  ReviewEditorial,
  ReviewEditorialBreakdownItem,
  ReviewFaqItem,
  ReviewLinkItem,
  ReviewProsCons,
  ReviewRequestedBy,
  ReviewViewerState,
} from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';
import { Button, Card, Rating } from './ui';

export function scoreMax(value: unknown, fallback = 5): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function ReviewScoreSummary({
  editorial,
  community,
  aggregateMax,
  aggregateAverage,
  aggregateCount,
}: {
  editorial?: ReviewEditorial;
  community?: ReviewCommunityScore;
  aggregateMax?: number;
  aggregateAverage?: number;
  aggregateCount?: number;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const editorialMax = scoreMax(editorial?.max, 5);
  const editorialScore = Number(editorial?.score ?? 0);
  const communityMax = scoreMax(community?.max ?? aggregateMax, 5);
  const communityScore = Number(community?.score ?? aggregateAverage ?? 0);
  const communityCount = Number(community?.count ?? aggregateCount ?? 0);
  const hasEditorial = editorialScore > 0 || Boolean(editorial?.hasReview) || Boolean(editorial?.summary);
  const hasCommunity = communityCount > 0 || communityScore > 0;

  if (!hasEditorial && !hasCommunity) return null;

  return (
    <Card>
      <Text style={styles.sectionTitle}>Scores</Text>
      <View style={styles.scoreGrid}>
        {hasEditorial ? (
          <View style={styles.scoreBox}>
            <Text style={styles.scoreEyebrow}>EDITORIAL</Text>
            <Text style={styles.scoreValue}>
              {editorialScore > 0 ? editorialScore.toFixed(1) : '—'}
              <Text style={styles.scoreMax}>/{editorialMax}</Text>
            </Text>
            {editorialScore > 0 ? <Rating value={(editorialScore / editorialMax) * 5} size={14} /> : null}
          </View>
        ) : null}
        {hasCommunity ? (
          <View style={styles.scoreBox}>
            <Text style={styles.scoreEyebrow}>COMMUNITY</Text>
            <Text style={styles.scoreValue}>
              {communityScore > 0 ? communityScore.toFixed(1) : '—'}
              <Text style={styles.scoreMax}>/{communityMax}</Text>
            </Text>
            <Text style={styles.muted}>{communityCount} review{communityCount === 1 ? '' : 's'}</Text>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export function AtAGlanceCard({ items }: { items?: ReviewAtAGlanceItem[] }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const safeItems = asArray<ReviewAtAGlanceItem>(items);
  if (safeItems.length === 0) return null;
  return (
    <Card>
      <Text style={styles.sectionTitle}>At a glance</Text>
      {safeItems.map((item, index) => (
        <View key={`${item.label}-${index}`} style={styles.glanceRow}>
          <Text style={styles.glanceLabel}>{item.label}</Text>
          <Text style={styles.glanceValue}>{item.value}</Text>
        </View>
      ))}
    </Card>
  );
}

export function EditorialBreakdownCard({
  breakdown,
  defaultMax = 5,
}: {
  breakdown?: ReviewEditorialBreakdownItem[];
  defaultMax?: number;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const safeBreakdown = asArray<ReviewEditorialBreakdownItem>(breakdown);
  if (safeBreakdown.length === 0) return null;
  return (
    <Card>
      <Text style={styles.sectionTitle}>Editorial breakdown</Text>
      {safeBreakdown.map((item, index) => {
        const max = scoreMax(item.max, defaultMax);
        const value = Number(item.value ?? 0);
        const pct = Math.max(0, Math.min(100, (value / max) * 100));
        return (
          <View key={`${item.label}-${index}`} style={styles.criterion}>
            <View style={styles.criterionTop}>
              <Text style={styles.criterionLabel}>{item.label}</Text>
              <Text style={styles.criterionScore}>{value}/{max}</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${pct}%` }]} />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

export function ProsConsCard({ prosCons, fallbackPros, fallbackCons }: { prosCons?: ReviewProsCons; fallbackPros?: string[]; fallbackCons?: string[] }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const pros = asArray<string>(prosCons?.pros?.length ? prosCons.pros : fallbackPros);
  const cons = asArray<string>(prosCons?.cons?.length ? prosCons.cons : fallbackCons);
  if (pros.length === 0 && cons.length === 0) return null;
  const prosLabel = prosCons?.labels?.pros || 'Pros';
  const consLabel = prosCons?.labels?.cons || 'Cons';
  return (
    <Card>
      <Text style={styles.sectionTitle}>Pros & cons</Text>
      {pros.length > 0 ? <Text style={styles.groupLabel}>{prosLabel}</Text> : null}
      {pros.map((pro, index) => (
        <View key={`pro-${index}`} style={styles.highlightRow}>
          <Ionicons name="add-circle-outline" size={17} color="#1E7A50" />
          <Text style={styles.highlightText}>{pro}</Text>
        </View>
      ))}
      {cons.length > 0 ? <Text style={[styles.groupLabel, { marginTop: spacing.sm }]}>{consLabel}</Text> : null}
      {cons.map((con, index) => (
        <View key={`con-${index}`} style={styles.highlightRow}>
          <Ionicons name="remove-circle-outline" size={17} color="#B13A3A" />
          <Text style={styles.highlightText}>{con}</Text>
        </View>
      ))}
    </Card>
  );
}

export function ReviewLinksCard({ links }: { links?: ReviewLinkItem[] }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const safeLinks = asArray<ReviewLinkItem>(links);
  if (safeLinks.length === 0) return null;
  return (
    <Card>
      <Text style={styles.sectionTitle}>Review links</Text>
      {safeLinks.map((link, index) => (
        <Pressable key={`${link.url}-${index}`} onPress={() => void openExternalUrl(link.url)} style={styles.linkRow}>
          <Ionicons name="link-outline" size={16} color={theme.primary} />
          <Text style={styles.linkText}>{link.text}</Text>
          {link.nofollow ? <Text style={styles.nofollow}>nofollow</Text> : null}
        </Pressable>
      ))}
    </Card>
  );
}

export function FaqCard({ items }: { items?: ReviewFaqItem[] }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const safeItems = asArray<ReviewFaqItem>(items);
  if (safeItems.length === 0) return null;
  return (
    <Card>
      <Text style={styles.sectionTitle}>FAQ</Text>
      {safeItems.map((item, index) => {
        const open = openIndex === index;
        return (
          <View key={`${item.question}-${index}`} style={styles.faqItem}>
            <Pressable onPress={() => setOpenIndex(open ? null : index)} style={styles.faqQuestionRow}>
              <Text style={styles.faqQuestion}>{item.question}</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textMuted} />
            </Pressable>
            {open ? (
              <Text style={styles.faqAnswer}>
                {asText(item.answer).replace(/<[^>]*>/g, '').trim()}
              </Text>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

export function AuthorVerificationCard({ verification }: { verification?: ReviewAuthorVerification }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const methods = asArray<ReviewAuthorVerificationMethod>(verification?.methods);
  const provenance = asArray<ReviewAuthorVerificationMethod>(verification?.provenance);
  if (!verification?.verified && methods.length === 0 && provenance.length === 0) return null;
  return (
    <Card>
      <View style={styles.row}>
        <Ionicons name="shield-checkmark" size={18} color={theme.primary} />
        <Text style={styles.sectionTitleInline}>Author verification</Text>
      </View>
      <Text style={styles.muted}>{verification?.verified ? 'Verified author' : 'Verification details'}</Text>
      <View style={styles.badgeWrap}>
        {methods.map((method, index) => (
          <View key={`${method.key ?? method.label}-${index}`} style={styles.badge}>
            <Text style={styles.badgeText}>{method.label}{method.status ? ` · ${method.status}` : ''}</Text>
          </View>
        ))}
      </View>
      {provenance.length > 0 ? (
        <View style={{ marginTop: spacing.sm }}>
          {provenance.map((item, index) => (
            <Text key={`${item.label}-${index}`} style={styles.muted}>
              {item.label}{item.at ? ` · ${item.at}` : ''}{item.status ? ` · ${item.status}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function RequestedByCard({ requestedBy }: { requestedBy?: ReviewRequestedBy | null }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  if (!requestedBy) return null;
  const name = requestedBy.name || requestedBy.title || 'Community request';
  return (
    <Card>
      <Text style={styles.sectionTitle}>Requested by</Text>
      <Text style={styles.bodyText}>{name}</Text>
      <Text style={styles.muted}>
        {[requestedBy.status, requestedBy.votes !== undefined ? `${requestedBy.votes} votes` : undefined].filter(Boolean).join(' · ')}
      </Text>
      {requestedBy.url ? (
        <Pressable onPress={() => void openExternalUrl(requestedBy.url!)} style={[styles.linkRow, { marginTop: spacing.sm }]}>
          <Ionicons name="open-outline" size={16} color={theme.primary} />
          <Text style={styles.linkText}>View requester</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export function ViewerActionsCard({
  viewerState,
  followTargetType = 'item',
  followTargetId,
  reportTargetType = 'review',
  reportTargetId,
  canInteract,
  onStateChange,
}: {
  viewerState?: ReviewViewerState;
  followTargetType?: 'item' | 'topic' | 'member';
  followTargetId?: string | number;
  reportTargetType?: 'post' | 'review' | 'request';
  reportTargetId?: number;
  canInteract: boolean;
  onStateChange?: (next: ReviewViewerState) => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const [busy, setBusy] = useState<'follow' | 'report' | null>(null);
  if (!viewerState || !canInteract) return null;
  const canFollow = Boolean(viewerState.canFollow) && followTargetId !== undefined;
  const canReport = Boolean(viewerState.canReport) && typeof reportTargetId === 'number';
  if (!canFollow && !canReport) return null;

  const doFollow = async () => {
    if (followTargetId === undefined || busy) return;
    setBusy('follow');
    try {
      const result = await followTarget({
        targetType: followTargetType,
        targetId: followTargetId,
        unfollow: Boolean(viewerState.following),
      });
      onStateChange?.({ ...viewerState, following: result.following });
    } catch (error) {
      Alert.alert('Could not update follow', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const doReport = async () => {
    if (typeof reportTargetId !== 'number' || busy) return;
    Alert.alert('Report concern', 'Select a reason', [
      { text: 'Cancel', style: 'cancel' },
      ...(['spam', 'inaccurate', 'harassment', 'impersonation', 'other'] as const).map((reason) => ({
        text: reason,
        onPress: async () => {
          setBusy('report');
          try {
            await submitReport({ targetType: reportTargetType, targetId: reportTargetId, reason });
            onStateChange?.({ ...viewerState, hasReported: true, canReport: false });
            Alert.alert('Report submitted', 'Thanks for letting us know.');
          } catch (error) {
            Alert.alert('Could not submit report', error instanceof Error ? error.message : 'Please try again.');
          } finally {
            setBusy(null);
          }
        },
      })),
    ]);
  };

  return (
    <Card>
      <Text style={styles.sectionTitle}>Your actions</Text>
      <View style={{ gap: spacing.sm }}>
        {canFollow ? (
          <Button
            title={viewerState.following ? 'Unfollow' : 'Follow'}
            variant="secondary"
            loading={busy === 'follow'}
            onPress={() => void doFollow()}
          />
        ) : null}
        {canReport ? (
          <Button
            title={viewerState.hasReported ? 'Reported' : 'Report concern'}
            variant="secondary"
            disabled={Boolean(viewerState.hasReported)}
            loading={busy === 'report'}
            onPress={() => void doReport()}
          />
        ) : null}
      </View>
    </Card>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    sectionTitle: { color: theme.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.md },
    sectionTitleInline: { color: theme.text, fontSize: 16, fontWeight: '800' },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
    muted: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
    bodyText: { color: theme.text, fontSize: 14, lineHeight: 20 },
    scoreGrid: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
    scoreBox: { flex: 1, minWidth: 120, backgroundColor: theme.surfaceAlt, borderRadius: radius.md, padding: spacing.md },
    scoreEyebrow: { color: theme.primary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
    scoreValue: { color: theme.text, fontSize: 24, fontWeight: '800', marginVertical: 4 },
    scoreMax: { color: theme.textMuted, fontSize: 14, fontWeight: '700' },
    glanceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border },
    glanceLabel: { color: theme.textMuted, fontSize: 13, flex: 1 },
    glanceValue: { color: theme.text, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right' },
    criterion: { marginBottom: spacing.md },
    criterionTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    criterionLabel: { color: theme.text, fontSize: 13, fontWeight: '600', flex: 1, paddingRight: spacing.sm },
    criterionScore: { color: theme.textMuted, fontSize: 12 },
    barTrack: { height: 7, borderRadius: radius.pill, backgroundColor: theme.surfaceAlt, overflow: 'hidden' },
    barFill: { height: '100%', backgroundColor: theme.primary, borderRadius: radius.pill },
    groupLabel: { color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: spacing.xs },
    highlightRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: spacing.sm },
    highlightText: { color: theme.text, fontSize: 13, flex: 1 },
    linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
    linkText: { color: theme.primary, fontSize: 13, fontWeight: '600', flex: 1 },
    nofollow: { color: theme.textMuted, fontSize: 10, fontWeight: '700' },
    faqItem: { borderBottomWidth: 1, borderBottomColor: theme.border, paddingVertical: 6 },
    faqQuestionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    faqQuestion: { color: theme.text, fontSize: 14, fontWeight: '700', flex: 1 },
    faqAnswer: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.sm, marginBottom: spacing.xs },
    badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
    badge: { backgroundColor: theme.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
    badgeText: { color: theme.text, fontSize: 11, fontWeight: '700' },
  });
}