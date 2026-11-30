import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AiAssistButton } from '@/components/AiAssistButton';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, Chip, EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import {
  createCommunityTopic,
  getComposerSpaces,
  type CommunitySpace,
} from '@/lib/gistwheelCommunity';
import { asArray } from '@/lib/guards';
import { clearDraft, getJsonDraft, saveJsonDraft } from '@/lib/storage';
import { spacing, useAppTheme } from '@/theme';

type TopicDraft = { title: string; content: string; tags: string };
const EMPTY_DRAFT: TopicDraft = { title: '', content: '', tags: '' };
const TOPIC_STARTER =
  'I’d like to start a discussion about…\n\nHere is some context:\n\nWhat do you think?';

export default function NewCommunityTopicScreen() {
  const params = useLocalSearchParams<{ space?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const initialSpace = useMemo(() => String(params.space ?? ''), [params.space]);
  const [spaceSlug, setSpaceSlug] = useState(initialSpace);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const draftHydrated = useRef(false);

  useEffect(() => {
    const saved = getJsonDraft<TopicDraft>('community-topic', EMPTY_DRAFT);
    setTitle(saved.title || '');
    setContent(saved.content || '');
    setTags(saved.tags || '');
    draftHydrated.current = true;
  }, []);

  useEffect(() => {
    if (draftHydrated.current) saveJsonDraft('community-topic', { title, content, tags });
  }, [title, content, tags]);

  // Only spaces where the viewer has create-post permission are offered.
  // BuddyNext cannot safely add an arbitrary member through REST, so the
  // composer follows Jetonomy's own member-scoped space picker.
  const spaces = useQuery({
    queryKey: [QUERY_KEYS.gistwheelComposerSpaces, user?.id ?? 0],
    queryFn: ({ signal }) => getComposerSpaces({ perPage: 100, signal }),
    enabled: Boolean(user),
    staleTime: 5 * 60 * 1000,
  });

  const items = asArray<CommunitySpace>(spaces.data?.items);
  const selectedSpace = items.find((space) => space.slug === spaceSlug);
  const parsedTags = useMemo(
    () =>
      Array.from(
        new Set(
          tags
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        ),
      ).slice(0, 8),
    [tags],
  );

  const mutation = useMutation({
    mutationFn: () =>
      createCommunityTopic({
        spaceSlug: selectedSpace?.slug,
        spaceId: selectedSpace?.id,
        title: title.trim() || undefined,
        content: content.trim(),
        tags: parsedTags,
      }),
    onSuccess: async (topic) => {
      clearDraft('community-topic');
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.gistwheelSpaceTopics] });
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.gistwheelComposerSpaces] });
      if (!topic?.id) {
        Alert.alert('Topic posted', 'Open the Gistwheel tab to find your new topic.');
        router.back();
        return;
      }
      router.replace({
        pathname: '/community/topic/[id]',
        params: { id: String(topic.id) },
      });
    },
  });

  const submit = () => {
    if (!selectedSpace) {
      Alert.alert(
        'Choose a space',
        'Select a community space where you can post, or join one first.',
      );
      return;
    }
    if (!content.trim()) {
      Alert.alert('Details required', 'Write the topic content before posting.');
      return;
    }
    mutation.mutate(undefined, {
      onError: (error) =>
        Alert.alert('Could not start topic', error instanceof Error ? error.message : 'Please try again.'),
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader title="Start a topic" subtitle="Post natively to a community space" showBack />

        {!user ? (
          <Card style={styles.notice}>
            <Text style={styles.noticeText}>Sign in with your Gistwheel account to post a topic.</Text>
            <Button
              title="Go to sign in"
              onPress={() => router.push('/login?next=/community%2Fnew')}
            />
          </Card>
        ) : null}

        <Text style={styles.label}>Choose a space</Text>
        {spaces.isPending ? <LoadingState label="Loading spaces you can post in…" /> : null}
        {spaces.isError ? (
          <ErrorState
            message={
              spaces.error instanceof Error
                ? spaces.error.message
                : 'Could not load the spaces you can post in.'
            }
            onRetry={() => spaces.refetch()}
          />
        ) : null}
        {spaces.isSuccess && items.length === 0 ? (
          <EmptyState
            title="No postable spaces yet"
            message="Join a community space first, then come back to start a topic."
          />
        ) : null}
        {items.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.spaceRow}>
            {items.map((space) => (
              <Chip
                key={space.id}
                label={space.name}
                active={selectedSpace?.id === space.id}
                onPress={() => setSpaceSlug(space.slug)}
              />
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.labelRow}>
          <Text style={styles.label}>Title (optional)</Text>
          <AiAssistButton
            kind="topic-title"
            context={selectedSpace?.name}
            current={title}
            onGenerated={setTitle}
          />
        </View>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="What should this topic be about?"
          placeholderTextColor={theme.textMuted}
          style={styles.shortInput}
        />

        <View style={styles.labelRow}>
          <Text style={styles.label}>Tags (optional)</Text>
          <AiAssistButton
            kind="topic-tags"
            context={title}
            current={tags}
            onGenerated={setTags}
          />
        </View>
        <TextInput
          value={tags}
          onChangeText={setTags}
          placeholder="Separate tags with commas"
          placeholderTextColor={theme.textMuted}
          style={styles.shortInput}
        />

        <View style={styles.labelRow}>
          <Text style={styles.label}>Topic</Text>
          <View style={styles.inlineActions}>
            <AiAssistButton
              kind="topic-body"
              context={`${title}${selectedSpace?.name ? ` in ${selectedSpace.name}` : ''}`}
              current={content}
              append
              onGenerated={setContent}
            />
            <Button
              title="Idea"
              variant="secondary"
              onPress={() => setContent((current) => current || TOPIC_STARTER)}
            />
          </View>
        </View>
        <TextInput
          value={content}
          onChangeText={setContent}
          multiline
          textAlignVertical="top"
          placeholder="Share the details of your topic…"
          placeholderTextColor={theme.textMuted}
          style={styles.input}
        />

        <Button
          title={mutation.isPending ? 'Posting…' : 'Post topic'}
          loading={mutation.isPending}
          disabled={!user || !selectedSpace || mutation.isPending || !content.trim()}
          onPress={submit}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    notice: { marginBottom: spacing.md },
    noticeText: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginBottom: spacing.sm },
    label: { color: theme.text, fontSize: 13, fontWeight: '800', marginTop: spacing.md, marginBottom: spacing.sm },
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    inlineActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      color: theme.text,
      padding: spacing.md,
      fontSize: 14,
      minHeight: 140,
    },
    shortInput: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      color: theme.text,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
      minHeight: 46,
    },
    spaceRow: { flexGrow: 0, marginBottom: spacing.xs },
  });
}
