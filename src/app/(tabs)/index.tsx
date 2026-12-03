import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AdSlot } from '@/components/AdSlot';
import { AppHeader } from '@/components/AppHeader';
import { EditorialReviewCard } from '@/components/EditorialReviewCard';
import { ReviewCard } from '@/components/ReviewCard';
import { Button, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useServer } from '@/context/ServerContext';
import { useAuth } from '@/context/AuthContext';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { getNotifications } from '@/lib/storage';
import { getBridgeNotifications, getBridgeUnreadMessageCount } from '@/lib/bridge';
import { getMediamackNotifications } from '@/lib/reviewNotifications';
import {
  getAppReviewFeed,
  getCommunityActivity,
  getCommunityLeaders,
  getFallbackReviewFeed,
} from '@/lib/gistwheel';
import { asArray } from '@/lib/guards';
import type {
  AppReviewFeedItem,
  CommunityActivityItem,
  CommunityLeader,
  HomeSchemaCategory,
  EditorialReviewItem,
  RequesterLeader,
  ReviewerLeader,
} from '@/lib/types';
import { radius, spacing, useAppTheme } from '@/theme';

type HomeFeedRow =
  | { kind: 'editorial'; id: string; item: EditorialReviewItem }
  | { kind: 'community'; id: string; item: Extract<AppReviewFeedItem, { kind: 'community' }> };

export default function HomeScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const styles = makeStyles(theme);
  const { capabilities } = useServer();
  const { user } = useAuth();
  const [schema, setSchema] = useState<string | undefined>();
  const [screenFocused, setScreenFocused] = useState(true);

  const schemaCategories = useMemo(
    () =>
      asArray<HomeSchemaCategory>(
        capabilities.config?.schemaCategories ?? capabilities.config?.schemaCards,
      ),
    [capabilities.config?.schemaCategories, capabilities.config?.schemaCards],
  );

  const reviewsCategoryId = useMemo(() => {
    const categories = capabilities.config?.categories ?? [];
    const match = categories.find(
      (category) =>
        category.slug === 'reviews' || (category.name ?? '').trim().toLowerCase() === 'reviews',
    );
    return Number(match?.id ?? 463) || 463;
  }, [capabilities.config?.categories]);

  const reviews = useInfiniteQuery({
    queryKey: [QUERY_KEYS.reviewFeed, 'home', schema ?? 'all'],
    queryFn: async ({ pageParam, signal }) => {
      const page = Number(pageParam ?? 1);
      try {
        return await getAppReviewFeed(page, 10, signal, schema);
      } catch {
        return getFallbackReviewFeed({ categoryId: reviewsCategoryId, page, perPage: 10, signal });
      }
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last && last.page < last.totalPages ? last.page + 1 : undefined,
  });

  const leaders = useQuery({
    queryKey: [QUERY_KEYS.communityLeaders],
    queryFn: ({ signal }) => getCommunityLeaders(signal),
    staleTime: 60 * 60 * 1000,
  });

  const communityActivity = useQuery({
    queryKey: ['community-activity'],
    queryFn: ({ signal }) => getCommunityActivity(7, signal),
    staleTime: 2 * 60 * 1000,
  });

  const bridgeNotifications = useQuery({
    queryKey: ['bridge-notifications', 'unread'],
    queryFn: ({ signal }) => getBridgeNotifications({ filter: 'unread', limit: 100, signal }),
    enabled: Boolean(user?.id),
    staleTime: 30 * 1000,
    refetchInterval: screenFocused && user?.id ? 60000 : false,
    refetchIntervalInBackground: false,
  });

  const mediamackNotifications = useQuery({
    queryKey: ['mediamack-notifications', 'unread'],
    queryFn: ({ signal }) => getMediamackNotifications(signal),
    enabled: Boolean(user?.id),
    staleTime: 30 * 1000,
    refetchInterval: screenFocused && user?.id ? 60000 : false,
    refetchIntervalInBackground: false,
  });

  const unreadMessages = useQuery({
    queryKey: ['bridge-unread-message-count', user?.id],
    queryFn: ({ signal }) => getBridgeUnreadMessageCount(signal),
    enabled: Boolean(user?.id),
    staleTime: 15 * 1000,
    refetchInterval: screenFocused && user?.id ? 60000 : false,
    refetchIntervalInBackground: false,
  });

  const localNotifications = useQuery({
    queryKey: ['local-notifications'],
    queryFn: getNotifications,
    staleTime: 0,
  });

  const activityItems = asArray<CommunityActivityItem>(communityActivity.data?.items);
  const activityAvailable = communityActivity.data?.available !== false;

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      void localNotifications.refetch();
      if (user?.id) {
        void bridgeNotifications.refetch();
        void mediamackNotifications.refetch();
        void unreadMessages.refetch();
      }
      return () => setScreenFocused(false);
    }, [user?.id, bridgeNotifications.refetch, mediamackNotifications.refetch, unreadMessages.refetch, localNotifications.refetch]),
  );

  useFocusEffect(
    useCallback(() => {
      void reviews.refetch();
    }, [reviews.refetch]),
  );

  const feedItems = useMemo(
    () =>
      asArray<{ items?: unknown[] }>(reviews.data?.pages).flatMap((page) =>
        asArray<unknown>(page?.items),
      ),
    [reviews.data],
  );
  const rows = useMemo<HomeFeedRow[]>(
    () =>
      feedItems
        .filter((item): item is AppReviewFeedItem => Boolean(item))
        .flatMap((item): HomeFeedRow[] =>
          item.kind === 'editorial'
            ? [{ kind: 'editorial', id: `editorial-${item.id}`, item }]
            : [{ kind: 'community', id: `review-${item.id}`, item }],
        ),
    [feedItems],
  );

  const openEditorial = (item: EditorialReviewItem) => {
    if (item.slug) {
      router.push({ pathname: '/post/[slug]', params: { slug: item.slug } });
      return;
    }
    if (item.permalink) void openExternalUrl(item.permalink);
  };

  const openLeader = (leader: CommunityLeader) => {
    const url = safeWebUrl(leader.url);
    if (url) void openExternalUrl(url);
  };

  const serverUnreadItems = [
    ...(bridgeNotifications.data?.items.filter((item) => item.isUnread) ?? []),
    ...(mediamackNotifications.data?.items.filter((item) => item.isUnread) ?? []),
  ];
  const localUnreadItems = (localNotifications.data ?? []).filter(
    (local) =>
      !local.read &&
      !serverUnreadItems.some(
        (server) =>
          server.title.trim().toLowerCase() === local.title.trim().toLowerCase() &&
          server.message.trim().toLowerCase() === local.body.trim().toLowerCase(),
      ),
  );
  const unreadNotifications = serverUnreadItems.length + localUnreadItems.length;

  const reviewerLeaders = asArray<ReviewerLeader>(leaders.data?.reviewers);
  const requesterLeaders = asArray<RequesterLeader>(leaders.data?.requesters);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlashList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) =>
          item.kind === 'editorial' ? (
            <EditorialReviewCard item={item.item} onPress={() => openEditorial(item.item)} />
          ) : (
            <ReviewCard
              review={item.item}
              authorName={item.item.author_name}
              authorAvatar={item.item.author_avatar}
              onPress={() =>
                router.push({ pathname: '/review/[id]', params: { id: String(item.item.id) } })
              }
            />
          )
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <AppHeader
              title="MEDIAMACK"
              eyebrow="HONEST REVIEWS"
              brand
              actions={
                <>
                  <Pressable
                    onPress={() => router.push('/search')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Search reviews"
                  >
                    <Ionicons name="search" size={22} color={theme.text} />
                  </Pressable>
                  <View style={styles.bellWrap}>
                    <Pressable
                      onPress={() =>
                        router.push(user ? '/messages' : '/login?next=/messages')
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={
                        unreadMessages.data
                          ? `Messages, ${unreadMessages.data} unread`
                          : 'Messages'
                      }
                    >
                      <Ionicons name="chatbubble-ellipses-outline" size={22} color={theme.text} />
                    </Pressable>
                    {(unreadMessages.data ?? 0) > 0 ? (
                      <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                        <Text style={styles.badgeText}>
                          {unreadMessages.data! > 99 ? '99+' : String(unreadMessages.data)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.bellWrap}>
                    <Pressable
                      onPress={() => router.push('/notifications')}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Notifications"
                    >
                      <Ionicons name="notifications-outline" size={22} color={theme.text} />
                    </Pressable>
                    {unreadNotifications > 0 ? (
                      <View style={[styles.badge, { backgroundColor: theme.community }]}>
                        <Text style={styles.badgeText}>{String(unreadNotifications)}</Text>
                      </View>
                    ) : null}
                  </View>
                </>
              }
            />

            <Pressable
              style={styles.messageShortcut}
              onPress={() => router.push(user ? '/messages' : '/login?next=/messages')}
              accessibilityRole="button"
              accessibilityLabel="View all messages"
            >
              <View style={styles.messageShortcutIcon}>
                <Ionicons name="chatbubbles-outline" size={20} color={theme.primary} />
              </View>
              <View style={styles.messageShortcutCopy}>
                <Text style={styles.messageShortcutTitle}>Your messages</Text>
                <Text style={styles.messageShortcutSubtitle}>
                  {(unreadMessages.data ?? 0) > 0
                    ? `${unreadMessages.data} unread ${unreadMessages.data === 1 ? 'message' : 'messages'}`
                    : 'Open your conversations'}
                </Text>
              </View>
              <Text style={styles.messageShortcutAction}>View all</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </Pressable>

            <View style={styles.hero}>
              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>HONEST REVIEWS</Text>
                <Text style={styles.heroTitle}>Find out what is worth your time.</Text>
                <Text style={styles.heroSubtitle}>
                  Real reviews and community discussions, all in one place.
                </Text>
              </View>
              <View style={styles.heroArt}>
                <Ionicons name="star" size={30} color="#FFFFFF" />
              </View>
            </View>

            <View style={styles.quickActions}>
              <View style={styles.quickActionsHeader}>
                <Text style={styles.quickActionsTitle}>Be part of the conversation</Text>
                <Text style={styles.quickActionsSubtitle}>
                  Share an experience, suggest what to review, or meet the community.
                </Text>
              </View>
              <View style={styles.quickActionRow}>
                <QuickActionCard
                  icon="create-outline"
                  title="Write a review"
                  description="Share your experience."
                  onPress={() =>
                    router.push(user ? '/review/new' : '/login?next=/review/new')
                  }
                  styles={styles}
                />
                <QuickActionCard
                  icon="bulb-outline"
                  title="Request a review"
                  description="Suggest what we cover."
                  onPress={() =>
                    router.push(user ? '/request-review' : '/login?next=/request-review')
                  }
                  styles={styles}
                />
              </View>
              <QuickActionCard
                icon="chatbubbles-outline"
                title="Chat with members"
                description="Find a member and start a private conversation."
                onPress={() =>
                  router.push(user ? '/messages/new' : '/login?next=/messages%2Fnew')
                }
                wide
                styles={styles}
              />
            </View>

            <AdSlot />

            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderCopy}>
                <Text style={styles.sectionTitle}>Community activity</Text>
                <Text style={styles.sectionMeta}>Requests, reviews and new members</Text>
              </View>
              <Pressable
                onPress={() => router.navigate('/requests')}
                accessibilityRole="button"
                accessibilityLabel="View review requests"
                hitSlop={8}
              >
                <View style={styles.sectionHeaderAction}>
                  <Text style={styles.sectionHeaderLink}>View requests</Text>
                  <Ionicons name="arrow-forward" size={15} color={theme.primary} />
                </View>
              </Pressable>
            </View>
            {communityActivity.isPending ? <LoadingState label="Loading community activity…" /> : null}
            {communityActivity.isError ? (
              <ErrorState
                message={
                  communityActivity.error instanceof Error
                    ? communityActivity.error.message
                    : 'Could not load community activity.'
                }
                onRetry={() => communityActivity.refetch()}
              />
            ) : null}
            {communityActivity.isSuccess && !activityAvailable ? (
              <EmptyState
                title="Activity unavailable"
                message="This site is running an older companion plugin. Update it to show recent community activity."
              />
            ) : null}
            {communityActivity.isSuccess && activityAvailable && activityItems.length === 0 ? (
              <EmptyState
                title="No activity yet"
                message="New requests, reviews and members will appear here."
              />
            ) : null}
            {communityActivity.isSuccess && activityAvailable && activityItems.length > 0 ? (
              <View style={styles.activityList}>
                {activityItems.map((item) => (
                  <CommunityActivityCard key={item.id} item={item} />
                ))}
              </View>
            ) : null}

            {reviewerLeaders.length > 0 || requesterLeaders.length > 0 ? (
              <View style={styles.leadersWrap}>
                {reviewerLeaders.length > 0 ? (
                  <LeaderSection title="Top reviewers" subtitle="Most helpful reviews" styles={styles}>
                    {reviewerLeaders.map((leader) => (
                      <ReviewerCard
                        key={`reviewer-${leader.userId}`}
                        leader={leader}
                        onPress={() => openLeader(leader)}
                        styles={styles}
                      />
                    ))}
                  </LeaderSection>
                ) : null}
                {requesterLeaders.length > 0 ? (
                  <LeaderSection title="Top requesters" subtitle="Requests fulfilled" styles={styles}>
                    {requesterLeaders.map((leader) => (
                      <RequesterCard
                        key={`requester-${leader.userId}`}
                        leader={leader}
                        onPress={() => openLeader(leader)}
                        styles={styles}
                      />
                    ))}
                  </LeaderSection>
                ) : null}
              </View>
            ) : null}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Latest reviews</Text>
              <Text style={styles.sectionMeta}>
                {reviews.data?.pages[0]?.source === 'companion'
                  ? 'Editorial + community'
                  : 'Website feed'}
              </Text>
            </View>

            {schemaCategories.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip label="All" active={!schema} onPress={() => setSchema(undefined)} />
                {schemaCategories.map((category) => {
                  const id = String(category.id);
                  return (
                    <Chip
                      key={id}
                      label={category.name || id}
                      active={schema === id}
                      onPress={() => setSchema(id)}
                    />
                  );
                })}
              </ScrollView>
            ) : null}

            {reviews.isPending ? <LoadingState label="Loading the latest reviews…" /> : null}
            {reviews.isError ? (
              <ErrorState
                message={reviews.error instanceof Error ? reviews.error.message : 'Could not load reviews.'}
                onRetry={() => reviews.refetch()}
              />
            ) : null}
            {reviews.isSuccess && rows.length === 0 ? (
              <EmptyState
                title="Nothing here yet"
                message="Try another category or check back soon."
              />
            ) : null}
          </View>
        }
        ListFooterComponent={
          reviews.hasNextPage ? (
            <View style={styles.footer}>
              <Button
                title={reviews.isFetchingNextPage ? 'Loading…' : 'Load more reviews'}
                variant="secondary"
                loading={reviews.isFetchingNextPage}
                onPress={() => reviews.fetchNextPage()}
              />
            </View>
          ) : undefined
        }
        refreshing={reviews.isRefetching && !reviews.isFetchingNextPage}
        onRefresh={() => reviews.refetch()}
      />
    </SafeAreaView>
  );
}

const ACTIVITY_META: Record<
  CommunityActivityItem['type'],
  { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; background: string }
> = {
  request: { icon: 'add-circle-outline', color: '#176BC7', background: 'rgba(23,107,199,0.12)' },
  review: { icon: 'star-outline', color: '#16A34A', background: 'rgba(22,163,74,0.12)' },
  registration: { icon: 'person-outline', color: '#0EA5A5', background: 'rgba(14,165,165,0.12)' },
  comment: { icon: 'chatbubble-outline', color: '#B45309', background: 'rgba(180,83,9,0.12)' },
};

function CommunityActivityCard({ item }: { item: CommunityActivityItem }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const router = useRouter();
  const meta = ACTIVITY_META[item.type];
  const safeItemUrl = item.url ? safeWebUrl(item.url) : undefined;
  const safeActorUrl = item.actor.url ? safeWebUrl(item.actor.url) : undefined;

  const open = () => {
    if (item.type === 'request') {
      router.push('/requests');
      return;
    }
    if (safeItemUrl) void openExternalUrl(safeItemUrl);
    else if (safeActorUrl) void openExternalUrl(safeActorUrl);
  };

  const cta =
    item.cta ||
    (item.type === 'request'
      ? 'View request'
      : item.type === 'registration'
        ? 'View profile'
        : item.type === 'review'
          ? 'Read review'
          : 'Join discussion');

  return (
    <View style={styles.activityCard}>
      <Pressable
        onPress={open}
        disabled={item.type !== 'request' && !safeItemUrl && !safeActorUrl}
        style={({ pressed }) => [styles.activityRow, pressed ? { opacity: 0.92 } : null]}
        android_ripple={{ color: theme.surfaceAlt }}
        accessibilityRole="button"
        accessibilityLabel={`${item.actor.name} ${item.action}${item.title ? ` ${item.title}` : ''}`}
      >
        <View style={[styles.activityIcon, { backgroundColor: meta.background }]}>
          <Ionicons name={meta.icon} size={17} color={meta.color} />
        </View>
        <View style={styles.activityBody}>
          <Text style={styles.activityLine}>
            <Text style={styles.activityActor}>{item.actor.name}</Text>
            <Text style={styles.activityAction}> {item.action}</Text>
            {item.title ? <Text style={styles.activityTitle}> {item.title}</Text> : null}
          </Text>
          <View style={styles.activityMetaRow}>
            <Text style={styles.activityTime}>{relativeTime(item.created_at)}</Text>
            <View style={styles.activityCta}>
              <Text style={styles.activityCtaText}>{cta}</Text>
              <Ionicons name="arrow-forward" size={13} color={theme.primary} />
            </View>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function QuickActionCard({
  icon,
  title,
  description,
  onPress,
  wide = false,
  styles,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
  wide?: boolean;
  styles: HomeStyles;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      style={({ pressed }) => [
        styles.quickActionCard,
        wide ? styles.quickActionWide : null,
        pressed ? { opacity: 0.88, transform: [{ scale: 0.99 }] } : null,
      ]}
      android_ripple={{ color: 'rgba(23,107,199,0.08)' }}
    >
      <View style={[styles.quickActionIcon, wide ? styles.quickActionIconWide : null]}>
        <Ionicons name={icon} size={21} color="#FFFFFF" />
      </View>
      <View style={styles.quickActionCopy}>
        <Text style={styles.quickActionTitle}>{title}</Text>
        <Text style={styles.quickActionDescription}>{description}</Text>
      </View>
      {wide ? <Ionicons name="arrow-forward" size={18} color="#E8543F" /> : null}
    </Pressable>
  );
}

function relativeTime(value?: string): string {
  if (!value) return 'recently';
  const source = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(source);
  if (Number.isNaN(date.getTime())) return 'recently';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function LeaderSection({
  title,
  subtitle,
  styles,
  children,
}: {
  title: string;
  subtitle: string;
  styles: HomeStyles;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.leaderSection}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionMeta}>{subtitle}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {children}
      </ScrollView>
      <View style={styles.leaderDivider} />
    </View>
  );
}

function ReviewerCard({
  leader,
  onPress,
  styles,
}: {
  leader: ReviewerLeader;
  onPress: () => void;
  styles: HomeStyles;
}) {
  return (
    <Pressable onPress={onPress} style={styles.leaderCard}>
      <Text style={styles.leaderName} numberOfLines={1}>
        {leader.name}
      </Text>
      <Text style={styles.leaderStat}>
        {leader.reviews} reviews · {leader.average.toFixed(1)} avg
      </Text>
      <Text style={styles.leaderSubStat}>{leader.helpful} helpful votes</Text>
      {leader.verified ? <Text style={styles.leaderBadge}>VERIFIED</Text> : null}
    </Pressable>
  );
}

function RequesterCard({
  leader,
  onPress,
  styles,
}: {
  leader: RequesterLeader;
  onPress: () => void;
  styles: HomeStyles;
}) {
  return (
    <Pressable onPress={onPress} style={styles.leaderCard}>
      <Text style={styles.leaderName} numberOfLines={1}>
        {leader.name}
      </Text>
      <Text style={styles.leaderStat}>
        {leader.requests} requests · {leader.fulfilled} fulfilled
      </Text>
    </Pressable>
  );
}

type HomeStyles = ReturnType<typeof makeStyles>;

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    bellWrap: { position: 'relative', padding: spacing.xs },
    messageShortcut: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.sm,
      marginBottom: spacing.md,
    },
    messageShortcutIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: theme.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    messageShortcutCopy: { flex: 1 },
    messageShortcutTitle: { color: theme.text, fontSize: 13, fontWeight: '800' },
    messageShortcutSubtitle: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    messageShortcutAction: { color: theme.primary, fontSize: 12, fontWeight: '800' },
    badge: {
      position: 'absolute',
      top: -2,
      right: -4,
      minWidth: 17,
      height: 17,
      borderRadius: 8.5,
      backgroundColor: theme.community,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.primary,
      borderWidth: 1,
      borderColor: theme.primary,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      shadowColor: '#000000',
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    heroCopy: { flex: 1, paddingRight: spacing.md },
    heroEyebrow: { color: '#FFE3DE', fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
    heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', lineHeight: 27, marginTop: spacing.xs },
    heroSubtitle: { color: '#FFF2EF', fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
    heroArt: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickActions: { marginBottom: spacing.lg },
    quickActionsHeader: { marginBottom: spacing.sm },
    quickActionsTitle: { color: theme.text, fontSize: 17, fontWeight: '800' },
    quickActionsSubtitle: { color: theme.textMuted, fontSize: 12, lineHeight: 18, marginTop: 3 },
    quickActionRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
    quickActionCard: {
      flex: 1,
      minHeight: 138,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.md,
      justifyContent: 'space-between',
      overflow: 'hidden',
    },
    quickActionWide: {
      flex: 0,
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      minHeight: 76,
      gap: spacing.md,
    },
    quickActionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickActionIconWide: { width: 42, height: 42, borderRadius: 14 },
    quickActionCopy: { flex: 1 },
    quickActionTitle: { color: theme.text, fontSize: 13, fontWeight: '800' },
    quickActionDescription: { color: theme.textMuted, fontSize: 11, lineHeight: 16, marginTop: 3 },
    leadersWrap: { marginBottom: spacing.md },
    leaderSection: { marginTop: spacing.sm },
    leaderCard: {
      minWidth: 168,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      padding: spacing.md,
      marginRight: spacing.sm,
    },
    leaderName: { color: theme.text, fontSize: 14, fontWeight: '800' },
    leaderStat: { color: theme.primary, fontSize: 12, fontWeight: '700', marginTop: 6 },
    leaderSubStat: { color: theme.textMuted, fontSize: 11, marginTop: 3 },
    leaderBadge: { color: theme.community, fontSize: 9, fontWeight: '900', marginTop: 6 },
    leaderDivider: { height: 1, backgroundColor: theme.border, marginTop: spacing.sm },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    sectionHeaderCopy: { flex: 1, paddingRight: spacing.sm },
    sectionHeaderAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 2 },
    sectionHeaderLink: { color: theme.primary, fontSize: 12, fontWeight: '800' },
    sectionTitle: { color: theme.text, fontSize: 17, fontWeight: '800' },
    sectionMeta: { color: theme.textMuted, fontSize: 11 },
    chips: { paddingRight: spacing.md, marginBottom: spacing.sm },
    activityList: { marginBottom: spacing.md },
    activityCard: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    activityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    activityIcon: {
      width: 36,
      height: 36,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    activityBody: { flex: 1, minWidth: 0 },
    activityLine: { color: theme.text, fontSize: 14, lineHeight: 21 },
    activityActor: { color: theme.text, fontWeight: '800' },
    activityAction: { color: theme.textMuted },
    activityTitle: { color: theme.text, fontWeight: '700' },
    activityMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: 4,
    },
    activityTime: { color: theme.textMuted, fontSize: 11 },
    activityCta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    activityCtaText: { color: theme.primary, fontSize: 11, fontWeight: '800' },
    footer: { marginTop: spacing.sm, marginBottom: spacing.md },
  });
}
