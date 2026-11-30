import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AiAssistButton } from '@/components/AiAssistButton';
import { Button, Card } from '@/components/ui';
import { QUERY_KEYS, SITE_URL } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { createReview, getReviewForm } from '@/lib/gistwheel';
import { asArray } from '@/lib/guards';
import { ApiError } from '@/lib/http';
import { clearDraft, getJsonDraft, saveJsonDraft } from '@/lib/storage';
import { pickPhotos, takePhoto, uploadPhoto, type PickedPhoto } from '@/lib/upload';
import type { ReviewFormCriterion } from '@/lib/types';
import { spacing, useAppTheme } from '@/theme';

type ReviewDraft = {
  rating: number;
  title: string;
  body: string;
  pros: string;
  cons: string;
  location: string;
  proofUrl: string;
  criteriaScores: Record<string, number>;
};

const REVIEW_STARTER =
  'Here is my experience with this item:\n\nWhat worked well:\n\nWhat could be better:\n\nOverall, I would…';

export default function NewReviewScreen() {
  const params = useLocalSearchParams<{ postId?: string; postTitle?: string; entityType?: string }>();
  const router = useRouter();
  const { user, mode } = useAuth();
  const { capabilities } = useServer();
  const theme = useAppTheme();
  const postId = Number(params.postId ?? 0);
  const entityType = String(params.entityType ?? 'post');
  const styles = makeStyles(theme);
  const canUpload =
    (mode === 'token' && capabilities.pluginUploads) || Boolean(user?.capabilities?.upload_files);

  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pros, setPros] = useState('');
  const [cons, setCons] = useState('');
  const [location, setLocation] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [criteriaScores, setCriteriaScores] = useState<Record<string, number>>({});
  const [mediaIds, setMediaIds] = useState<number[]>([]);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const draftKey = `review:${entityType}:${postId}`;
  const draftHydrated = useRef(false);

  useEffect(() => {
    const saved = getJsonDraft<ReviewDraft>(draftKey, {
      rating: 0,
      title: '',
      body: '',
      pros: '',
      cons: '',
      location: '',
      proofUrl: '',
      criteriaScores: {},
    });
    setRating(Number(saved.rating) || 0);
    setTitle(saved.title || '');
    setBody(saved.body || '');
    setPros(saved.pros || '');
    setCons(saved.cons || '');
    setLocation(saved.location || '');
    setProofUrl(saved.proofUrl || '');
    setCriteriaScores(saved.criteriaScores || {});
    draftHydrated.current = true;
  }, [draftKey]);

  useEffect(() => {
    if (!draftHydrated.current) return;
    saveJsonDraft(draftKey, {
      rating,
      title,
      body,
      pros,
      cons,
      location,
      proofUrl,
      criteriaScores,
    });
  }, [draftKey, rating, title, body, pros, cons, location, proofUrl, criteriaScores]);

  const formQuery = useQuery({
    queryKey: [QUERY_KEYS.reviewForm ?? 'review-form', postId, entityType],
    queryFn: ({ signal }) => getReviewForm({ targetPostId: postId, entityType }, signal),
    enabled: postId > 0,
    staleTime: 5 * 60 * 1000,
  });

  const criteria = useMemo<ReviewFormCriterion[]>(
    () =>
      asArray<ReviewFormCriterion>(formQuery.data?.criteria).filter((item) =>
        Boolean(item?.key && item?.label),
      ),
    [formQuery.data?.criteria],
  );
  const fields = formQuery.data?.fields;

  useEffect(() => {
    if (criteria.length === 0) return;
    setCriteriaScores((current) => {
      const next = { ...current };
      for (const item of criteria) {
        if (next[item.key] === undefined) next[item.key] = 0;
      }
      return next;
    });
  }, [criteria]);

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

  const showTitle = fields?.title !== false;
  const showBody = fields?.body !== false;
  const showPros = fields?.pros !== false;
  const showCons = fields?.cons !== false;
  const showLocation = fields?.location !== false;
  const showProofUrl = fields?.proofUrl !== false;
  const showCoords = fields?.coords !== false;
  const showMedia = fields?.media !== false;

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

  const setCriterion = (key: string, next: number, max: number) => {
    const clamped = Math.max(0, Math.min(max, next));
    setCriteriaScores((current) => ({ ...current, [key]: clamped }));
  };

  const submit = async () => {
    if (rating < 1 || (showBody && !body.trim())) {
      Alert.alert('Almost there', 'Add a rating and a few words about your experience.');
      return;
    }
    const lat = latitude.trim() ? Number(latitude) : undefined;
    const lng = longitude.trim() ? Number(longitude) : undefined;
    if ((latitude.trim() && !Number.isFinite(lat)) || (longitude.trim() && !Number.isFinite(lng))) {
      Alert.alert('Invalid coordinates', 'Latitude and longitude must be valid numbers.');
      return;
    }

    setBusy(true);
    try {
      await createReview({
        targetPostId: postId,
        entityType,
        rating,
        title: title.trim(),
        body: body.trim(),
        mediaIds,
        pros: pros.split('\n').map((item) => item.trim()).filter(Boolean),
        cons: cons.split('\n').map((item) => item.trim()).filter(Boolean),
        criteria: criteria
          .map((item) => ({ key: item.key, score: Number(criteriaScores[item.key] ?? 0) }))
          .filter((item) => item.score > 0),
        location: location.trim() || undefined,
        proofUrl: proofUrl.trim() || undefined,
        latitude: Number.isFinite(lat) ? lat : undefined,
        longitude: Number.isFinite(lng) ? lng : undefined,
      });
      clearDraft(draftKey);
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

        {criteria.length > 0 ? (
          <View style={styles.criteriaBlock}>
            <Text style={styles.label}>Criteria</Text>
            {criteria.map((item) => {
              const max = Number(item.max ?? 5) || 5;
              const score = Number(criteriaScores[item.key] ?? 0);
              return (
                <View key={item.key} style={styles.criterionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.criterionLabel}>{item.label}</Text>
                    <Text style={styles.muted}>{score}/{max}</Text>
                  </View>
                  <View style={styles.stepper}>
                    <Pressable style={styles.stepBtn} onPress={() => setCriterion(item.key, score - 1, max)}>
                      <Ionicons name="remove" size={18} color={theme.text} />
                    </Pressable>
                    <Text style={styles.stepValue}>{score}</Text>
                    <Pressable style={styles.stepBtn} onPress={() => setCriterion(item.key, score + 1, max)}>
                      <Ionicons name="add" size={18} color={theme.text} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {showTitle ? (
          <>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Headline</Text>
              <AiAssistButton
                kind="review-title"
                context={String(params.postTitle ?? entityType)}
                current={title}
                onGenerated={setTitle}
              />
            </View>
            <TextInput value={title} onChangeText={setTitle} style={styles.input} placeholder="Sum it up in one line" placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showBody ? (
          <>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Your review</Text>
              <View style={styles.inlineActions}>
                <AiAssistButton
                  kind="review-body"
                  context={`${String(params.postTitle ?? entityType)}${title ? `: ${title}` : ''}`}
                  current={body}
                  append
                  onGenerated={setBody}
                />
                <Button title="Idea" variant="secondary" onPress={() => setBody((current) => current || REVIEW_STARTER)} />
              </View>
            </View>
            <TextInput value={body} onChangeText={setBody} style={[styles.input, styles.textArea]} multiline placeholder="What did you like? What could be better?" placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showPros ? (
          <>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Pros (one per line)</Text>
              <AiAssistButton
                kind="review-pros"
                context={String(params.postTitle ?? entityType)}
                current={pros}
                append
                onGenerated={setPros}
              />
            </View>
            <TextInput value={pros} onChangeText={setPros} style={styles.input} multiline placeholder="Great build quality" placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showCons ? (
          <>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Cons (one per line)</Text>
              <AiAssistButton
                kind="review-cons"
                context={String(params.postTitle ?? entityType)}
                current={cons}
                append
                onGenerated={setCons}
              />
            </View>
            <TextInput value={cons} onChangeText={setCons} style={styles.input} multiline placeholder="Short battery life" placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showLocation ? (
          <>
            <Text style={styles.label}>Location (optional)</Text>
            <TextInput value={location} onChangeText={setLocation} style={styles.input} placeholder="City, country" placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showProofUrl ? (
          <>
            <Text style={styles.label}>Proof URL (optional)</Text>
            <TextInput value={proofUrl} onChangeText={setProofUrl} style={styles.input} autoCapitalize="none" placeholder="https://..." placeholderTextColor={theme.textMuted} />
          </>
        ) : null}

        {showCoords ? (
          <View style={styles.coordRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Latitude (optional)</Text>
              <TextInput value={latitude} onChangeText={setLatitude} style={styles.input} keyboardType="decimal-pad" placeholder="0.0000" placeholderTextColor={theme.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Longitude (optional)</Text>
              <TextInput value={longitude} onChangeText={setLongitude} style={styles.input} keyboardType="decimal-pad" placeholder="0.0000" placeholderTextColor={theme.textMuted} />
            </View>
          </View>
        ) : null}

        {showMedia ? (
          <>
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
          </>
        ) : null}

        <Button title="Submit review" onPress={() => void submit()} loading={busy} />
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
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    inlineActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 48, color: theme.text },
    textArea: { minHeight: 110, textAlignVertical: 'top' },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    criteriaBlock: { marginBottom: spacing.sm },
    criterionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.border },
    criterionLabel: { color: theme.text, fontSize: 14, fontWeight: '600' },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border },
    stepValue: { color: theme.text, fontWeight: '800', minWidth: 20, textAlign: 'center' },
    photoActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
    thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: theme.surfaceAlt },
    muted: { color: theme.textMuted, fontSize: 13, marginTop: spacing.sm },
    note: { gap: spacing.sm, backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: spacing.md, marginTop: spacing.sm },
    linkText: { color: theme.primary, fontWeight: '700', fontSize: 13 },
    coordRow: { flexDirection: 'row', gap: spacing.sm },
  });
}