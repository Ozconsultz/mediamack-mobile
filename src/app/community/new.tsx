import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, Chip, LoadingState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import {
  createCommunityTopic,
  getCommunitySpaces,
} from '@/lib/gistwheelCommunity';
import { spacing, useAppTheme } from '@/theme';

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

  const spaces = useQuery({
    queryKey: [QUERY_KEYS.gistwheelSpaces, 'new-topic'],
    queryFn: ({ signal }) => getCommunitySpaces({ perPage: 50, signal }),
    staleTime: 10 * 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: () =>
      createCommunityTopic({
        spaceSlug: spaceSlug || undefined,
        title: title.trim() || undefined,
        content: content.trim(),
      }),
    onSuccess: async (topic) => {
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.gistwheelSpaceTopics] });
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
        <AppHeader title="Start a topic" subtitle="Post natively to a Gistwheel space" showBack />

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
        {spaces.isPending ? <LoadingState label="Loading spaces…" /> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.spaceRow}>
          <Chip label="Default" active={!spaceSlug} onPress={() => setSpaceSlug('')} />
          {(spaces.data?.items ?? []).map((space) => (
            <Chip
              key={space.id}
              label={space.name}
              active={spaceSlug === space.slug}
              onPress={() => setSpaceSlug(space.slug)}
            />
          ))}
        </ScrollView>

        <Text style={styles.label}>Title (optional)</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="What should this topic be about?"
          placeholderTextColor={theme.textMuted}
          style={styles.input}
        />

        <Text style={styles.label}>Topic</Text>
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
          disabled={!user || mutation.isPending || !content.trim()}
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
    spaceRow: { flexGrow: 0, marginBottom: spacing.xs },
  });
}
