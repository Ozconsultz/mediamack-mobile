import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AiAssistButton } from '@/components/AiAssistButton';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, Chip, ErrorState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import {
  createReviewRequest,
  getReviewRequestFields,
  type ReviewRequestField,
  type ReviewRequestFieldOption,
} from '@/lib/gistwheel';
import { asArray } from '@/lib/guards';
import { getPreference, savePreference } from '@/lib/storage';
import { spacing, useAppTheme } from '@/theme';

type SchemaOption = { id?: number | string; name?: string; [key: string]: unknown };

export default function RequestReviewScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { capabilities } = useServer();
  const styles = makeStyles(theme);

  const schemaOptions = useMemo<SchemaOption[]>(
    () =>
      asArray<SchemaOption>(
        capabilities.config?.schemaCategories ?? capabilities.config?.schemaCards,
      ),
    [capabilities.config?.schemaCategories, capabilities.config?.schemaCards],
  );

  const [schema, setSchema] = useState(() => getPreference('reviewRequest.schema', ''));
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});

  const selectedSchema = String(schema || schemaOptions[0]?.id || '');
  const schemaLabel =
    schemaOptions.find((option) => String(option.id) === selectedSchema)?.name || 'item';
  useEffect(() => {
    setFieldValues({});
  }, [selectedSchema]);

  const chooseSchema = (value: string) => {
    setSchema(value);
    savePreference('reviewRequest.schema', value);
  };

  const fieldsQuery = useQuery({
    queryKey: [QUERY_KEYS.reviewRequestFields, selectedSchema],
    queryFn: ({ signal }) => getReviewRequestFields(selectedSchema, signal),
    enabled: Boolean(selectedSchema),
    staleTime: 10 * 60 * 1000,
  });
  const requestFields = useMemo(
    () => asArray<ReviewRequestField>(fieldsQuery.data?.fields),
    [fieldsQuery.data],
  );

  const applyStarter = () => {
    const label =
      schemaOptions.find((option) => String(option.id) === selectedSchema)?.name || 'this item';
    setTitle((current) => current || `${label} review request`);
    if (requestFields.length === 0) {
      setNote(
        (current) =>
          current || `I’d like the team to consider reviewing ${label}. My main reason is…`,
      );
    }
  };

  const mutation = useMutation({
    mutationFn: () =>
      createReviewRequest({
        schema: selectedSchema,
        title: title.trim(),
        note: note.trim() || undefined,
        referenceUrl: referenceUrl.trim() || undefined,
        fields: fieldValues,
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['review-requests'] }),
        queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.requests] }),
      ]);
      Alert.alert('Request submitted', result.message || 'Thanks! We will review your suggestion.', [
        { text: 'Done', onPress: () => router.back() },
      ]);
    },
  });

  const submit = () => {
    if (!selectedSchema) {
      Alert.alert('Choose an item type', 'Select the type of item you would like reviewed.');
      return;
    }
    if (title.trim().length < 2) {
      Alert.alert('Item name required', 'Enter the name of the item you would like reviewed.');
      return;
    }
    const missing = requestFields.find((field) => field.required && !(fieldValues[field.name] ?? '').trim());
    if (missing) {
      Alert.alert('Item detail required', `Please complete “${missing.label}”.`);
      return;
    }
    mutation.mutate(undefined, {
      onError: (error) => {
        const message = error instanceof Error ? error.message : 'Please try again.';
        Alert.alert(
          'Could not submit request',
          /sign in|token|unauthori[sz]ed|401/i.test(message)
            ? 'Sign in again and try submitting your request.'
            : /disabled|closed|unavailable/i.test(message)
              ? 'Review requests are closed on this site right now.'
              : message,
        );
      },
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader title="Request a review" subtitle="Suggest an item for the community" showBack />

        {!user ? (
          <Card style={styles.notice}>
            <Text style={styles.noticeText}>Sign in to submit a review request.</Text>
            <Button title="Go to sign in" onPress={() => router.push('/login?next=/request-review')} />
          </Card>
        ) : null}

        {schemaOptions.length === 0 ? (
          <ErrorState message="Item types are not available yet. Update the companion plugin or try again later." />
        ) : (
          <>
            <Text style={styles.label}>Item type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              {schemaOptions.map((option) => (
                <Chip
                  key={String(option.id)}
                  label={option.name || String(option.id)}
                  active={(schema || schemaOptions[0]?.id) === String(option.id)}
                  onPress={() => chooseSchema(String(option.id))}
                />
              ))}
            </ScrollView>

            <View style={styles.labelRow}>
              <Text style={styles.label}>Item name</Text>
              <AiAssistButton
                kind="request-title"
                context={schemaLabel}
                current={title}
                onGenerated={setTitle}
              />
            </View>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What should we review?"
              placeholderTextColor={theme.textMuted}
              style={styles.shortInput}
              maxLength={180}
            />
            <Button
              title="Add starter text"
              variant="secondary"
              onPress={applyStarter}
            />

            {fieldsQuery.isPending ? (
              <Text style={styles.noticeText}>Loading item details for this type…</Text>
            ) : requestFields.length > 0 ? (
              requestFields.map((field) => {
                const options = asArray<ReviewRequestFieldOption>(field.options);
                const canAssist =
                  options.length === 0 && field.type !== 'url' && field.type !== 'image';
                const currentValue = fieldValues[field.name] ?? '';
                return (
                  <View key={`${selectedSchema}-${field.name}`} style={styles.fieldBlock}>
                    <View style={styles.labelRow}>
                      <Text style={styles.label}>
                        {field.label}
                        {field.required ? ' *' : ''}
                      </Text>
                      {canAssist ? (
                        <AiAssistButton
                          kind="request-field"
                          context={`${schemaLabel}: ${title || 'review request'}. Field: ${field.label}`}
                          current={currentValue}
                          onGenerated={(value) =>
                            setFieldValues((values) => ({ ...values, [field.name]: value.slice(0, 500) }))
                          }
                        />
                      ) : null}
                    </View>
                    {options.length > 0 ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                        {options.map((option) => (
                          <Chip
                            key={`${field.name}-${option.value}`}
                            label={option.label || 'Not specified'}
                            active={(fieldValues[field.name] ?? '') === option.value}
                            onPress={() =>
                              setFieldValues((current) => ({ ...current, [field.name]: option.value }))
                            }
                          />
                        ))}
                      </ScrollView>
                    ) : (
                      <TextInput
                        value={fieldValues[field.name] ?? ''}
                        onChangeText={(value) =>
                          setFieldValues((current) => ({ ...current, [field.name]: value }))
                        }
                        placeholder={field.label}
                        placeholderTextColor={theme.textMuted}
                        style={field.multiline ? styles.input : styles.shortInput}
                        multiline={field.multiline}
                        textAlignVertical={field.multiline ? 'top' : 'auto'}
                        autoCapitalize={field.type === 'image' || field.type === 'url' ? 'none' : 'sentences'}
                        keyboardType={field.type === 'image' || field.type === 'url' ? 'url' : 'default'}
                        maxLength={500}
                      />
                    )}
                  </View>
                );
              })
            ) : (
              <>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Why do you want this reviewed? (optional)</Text>
                  <AiAssistButton
                    kind="request-note"
                    context={`${schemaLabel}: ${title || 'review request'}`}
                    current={note}
                    append
                    onGenerated={(value) => setNote(value.slice(0, 1000))}
                  />
                </View>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  multiline
                  textAlignVertical="top"
                  placeholder="Add a short note…"
                  placeholderTextColor={theme.textMuted}
                  style={styles.input}
                  maxLength={1000}
                />

                <Text style={styles.label}>Reference link (optional)</Text>
                <TextInput
                  value={referenceUrl}
                  onChangeText={setReferenceUrl}
                  placeholder="https://…"
                  placeholderTextColor={theme.textMuted}
                  style={styles.shortInput}
                  autoCapitalize="none"
                  keyboardType="url"
                />
              </>
            )}

            <Button
              title={mutation.isPending ? 'Submitting…' : 'Submit request'}
              loading={mutation.isPending}
              disabled={!user || schemaOptions.length === 0 || title.trim().length < 2 || mutation.isPending}
              onPress={submit}
            />
          </>
        )}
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
    labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
    chipRow: { flexGrow: 0, marginBottom: spacing.xs },
    fieldBlock: { marginBottom: spacing.xs },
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
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      color: theme.text,
      padding: spacing.md,
      fontSize: 14,
      minHeight: 110,
    },
  });
}
