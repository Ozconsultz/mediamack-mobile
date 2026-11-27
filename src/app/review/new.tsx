import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { SITE_URL } from '@/config';
import { createReview } from '@/lib/gistwheel';
import { ApiError } from '@/lib/http';
import { pickPhotos, takePhoto, uploadPhoto, type PickedPhoto } from '@/lib/upload';
import { spacing, useAppTheme } from '@/theme';

export default function NewReviewScreen() {
  const params = useLocalSearchParams<{ postId?: string; postTitle?: string }>();
  const router = useRouter();
  const { user, mode } = useAuth();
  const { capabilities } = useServer();
  const theme = useAppTheme();
  const postId = Number(params.postId ?? 0);
  const styles = makeStyles(theme);
  const canUpload =
    (mode === 'token' && capabilities.pluginUploads) || Boolean(user?.capabilities?.upload_files);

  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pros, setPros] = useState('');
  const [cons, setCons] = useState('');
  const [mediaIds, setMediaIds] = useState<number[]>([]);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <SafeAreaView style={styles.safe}>
        <Card>
          <Text style={styles.title}>Sign in to write a review</Text>
          <Button title="Sign in" onPress={() => router.push('/login?next=/review/new')} />
        </Card>
      </SafeAreaView>
    );
  }

  if (!postId) {
    return (
      <SafeAreaView style={styles.safe}>
        <Card>
          <Text style={styles.title}>Choose what you are reviewing</Text>
          <Button title="Search items" onPress={() => router.push('/search?pickForReview=1')} />
        </Card>
      </SafeAreaView>
    );
  }

  const addPhotos = async (photos: PickedPhoto[]) => {
    if (photos.length === 0) return;
    setUploading(true);
    try {
      for (const photo of photos) {
        const uploaded = await uploadPhoto(photo);
        setMediaIds((ids) => [...ids, uploaded.id]);
        setThumbnails((items) => [...items, photo.uri]);
      }
    } catch (error) {
      Alert.alert('Upload failed', error instanceof ApiError ? error.message : 'Could not upload that photo.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (rating < 1 || !body.trim()) {
      Alert.alert('Almost there', 'Add a rating and a few words about your experience.');
      return;
    }
    setBusy(true);
    try {
      await createReview({
        targetPostId: postId,
        rating,
        title: title.trim(),
        body: body.trim(),
        mediaIds,
        pros: pros.split('\n').map((item) => item.trim()).filter(Boolean),
        cons: cons.split('\n').map((item) => item.trim()).filter(Boolean),
      });
      Alert.alert('Review submitted', 'Your review will appear once it has been approved.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert('Could not submit', error instanceof ApiError ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Write a review</Text>
        </View>
        <Text style={styles.item}>{params.postTitle ?? `Item #${postId}`}</Text>

        <Text style={styles.label}>Your rating</Text>
        <View style={styles.ratingRow}>
          {[1, 2, 3, 4, 5].map((value) => (
            <Pressable key={value} onPress={() => setRating(value)} hitSlop={6}>
              <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={34} color="#F5A623" />
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Headline</Text>
        <TextInput value={title} onChangeText={setTitle} style={styles.input} placeholder="Sum it up in one line" placeholderTextColor={theme.textMuted} />

        <Text style={styles.label}>Your review</Text>
        <TextInput value={body} onChangeText={setBody} style={[styles.input, styles.textArea]} multiline placeholder="What did you like? What could be better?" placeholderTextColor={theme.textMuted} />

        <Text style={styles.label}>Pros (one per line)</Text>
        <TextInput value={pros} onChangeText={setPros} style={styles.input} multiline placeholder="Great build quality" placeholderTextColor={theme.textMuted} />

        <Text style={styles.label}>Cons (one per line)</Text>
        <TextInput value={cons} onChangeText={setCons} style={styles.input} multiline placeholder="Short battery life" placeholderTextColor={theme.textMuted} />

        <Text style={styles.label}>Photos</Text>
        {canUpload ? (
          <>
            <View style={styles.photoActions}>
              <Button title="Choose photos" variant="secondary" onPress={() => void pickPhotos().then(addPhotos)} />
              <Button title="Take photo" variant="secondary" onPress={() => void takePhoto().then((photo) => addPhotos(photo ? [photo] : []))} />
            </View>
            {uploading ? <Text style={styles.muted}>Uploading photos…</Text> : null}
            {thumbnails.length > 0 ? (
              <View style={styles.thumbs}>
                {thumbnails.map((uri, index) => (
                  <Image key={`${uri}-${index}`} source={uri} style={styles.thumb} contentFit="cover" />
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
            <Text style={styles.muted}>
              Photo uploads need the mobile plugin or a WordPress account with upload permissions.
              You can still submit a text review.
            </Text>
            <Pressable onPress={() => router.push({ pathname: '/web', params: { url: SITE_URL } })}>
              <Text style={styles.linkText}>Add photos on the website instead</Text>
            </Pressable>
          </View>
        )}

        <Button title="Submit review" onPress={submit} loading={busy} />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xxl },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    headerTitle: { color: theme.text, fontSize: 20, fontWeight: '800' },
    title: { color: theme.text, fontSize: 20, fontWeight: '800', marginBottom: spacing.md },
    item: { color: theme.primary, fontWeight: '700', marginBottom: spacing.lg },
    label: { color: theme.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 48, color: theme.text },
    textArea: { minHeight: 110, textAlignVertical: 'top' },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    photoActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
    thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: theme.surfaceAlt },
    muted: { color: theme.textMuted, fontSize: 13, marginTop: spacing.sm },
    note: { gap: spacing.sm, backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: spacing.md, marginTop: spacing.sm },
    linkText: { color: theme.primary, fontWeight: '700', fontSize: 13 },
  });
}
