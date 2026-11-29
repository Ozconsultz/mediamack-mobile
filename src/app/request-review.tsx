import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card, Chip, ErrorState } from '@/components/ui';
import { QUERY_KEYS } from '@/config';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { createReviewRequest, getReviewRequestFields } from '@/lib/gistwheel';
import { spacing, useAppTheme } from '@/theme';

export default function RequestReviewScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { capabilities } = useServer();
  const styles = makeStyles(theme);

  const schemaOptions = useMemo(
    () => capabilities.config?.schemaCategories ?? capabilities.config?.schemaCards ?? [],
    [capabilities.config?.schemaCategories, capabilities.config?.schemaCards],
  );

  const [schema, setSchema] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});

  const selectedSchema = String(schema || schemaOptions[0]?.id || '');
  useEffect(() => {
    setFieldValues({});
  }, [selectedSchema]);

  const fieldsQuery = useQuery({
    queryKey: [QUERY_KEYS.reviewRequestFields, selectedSchema],
    queryFn: ({ signal }) => getReviewRequestFields(selectedSchema, signal),
    enabled: Boolean(selectedSchema),
    staleTime: 10 * 60 * 1000,
  });
  const requestFields = fieldsQuery.data?.fields ?? [];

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
                  onPress={() => setSchema(String(option.id))}
                />
              ))}
            </ScrollView>

            <Text style={styles.label}>Item name</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="What should we review?"
              placeholderTextColor={theme.textMuted}
              style={styles.shortInput}
              maxLength={180}
            />

            {fieldsQuery.isPending ? (
              <Text style={styles.noticeText}>Loading item details for this type…</Text>
            ) : requestFields.length > 0 ? (
              requestFields.map((field) => (
                <View key={`${selectedSchema}-${field.name}`} style={styles.fieldBlock}>
                  <Text style={styles.label}>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </Text>
                  {field.options.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                      {field.options.map((option) => (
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
              ))
            ) : (
              <>
                <Text style={styles.label}>Why do you want this reviewed? (optional)</Text>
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
