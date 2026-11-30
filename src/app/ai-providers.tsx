import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';
import {
  AI_PROVIDER_DISCLOSURE,
  testAiProvider,
} from '@/lib/aiAssist';
import {
  AI_PROVIDERS,
  AI_PROVIDER_IDS,
  aiProviderRequiresKey,
  clearAiKey,
  hasAiKey,
  saveAiKey,
  type AiProviderId,
} from '@/lib/aiKeys';
import { openExternalUrl } from '@/lib/browser';
import { radius, spacing, useAppTheme } from '@/theme';

export default function AiProvidersScreen() {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const { settings, update } = useSettings();
  const provider = settings.aiProvider;
  const meta = AI_PROVIDERS[provider];
  const needsKey = aiProviderRequiresKey(provider);

  const [keyValue, setKeyValue] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let active = true;
    setKeyValue('');
    void hasAiKey(provider).then((saved) => {
      if (active) setKeySaved(saved);
    });
    return () => {
      active = false;
    };
  }, [provider]);

  const choose = async (next: AiProviderId) => {
    if (next === provider) return;
    await update({ aiProvider: next });
  };

  const save = async () => {
    setBusy(true);
    try {
      await saveAiKey(provider, keyValue);
      setKeyValue('');
      setKeySaved(true);
      Alert.alert('Key saved', `${meta.shortLabel} will be used for AI drafts on this device.`);
    } catch (error) {
      Alert.alert('Could not save key', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await clearAiKey(provider);
      setKeyValue('');
      setKeySaved(false);
      Alert.alert('Key removed', `${meta.shortLabel} AI buttons are now hidden until you add a key.`);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const result = await testAiProvider(provider);
      Alert.alert('Connection OK', result);
    } catch (error) {
      Alert.alert(
        'Connection failed',
        error instanceof Error ? error.message : 'The provider could not be reached.',
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader
          title="AI providers"
          subtitle="Choose where public drafts are generated"
          showBack
        />

        <Card>
          <Text style={styles.sectionTitle}>How this works</Text>
          <Text style={styles.body}>
            {AI_PROVIDER_DISCLOSURE}
          </Text>
          <Text style={styles.body}>
            AI buttons stay hidden in private Messages. The selected provider is only used after you
            turn on AI writing assist in Settings.
          </Text>
        </Card>

        <Text style={styles.sectionLabel}>Provider</Text>
        <Card>
          {AI_PROVIDER_IDS.map((id) => {
            const item = AI_PROVIDERS[id];
            const active = id === provider;
            return (
              <Pressable
                key={id}
                onPress={() => void choose(id)}
                style={({ pressed }) => [
                  styles.providerRow,
                  { opacity: pressed ? 0.75 : 1 },
                  active ? styles.providerRowActive : null,
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.providerName}>{item.label}</Text>
                  <Text style={styles.providerDescription}>{item.description}</Text>
                </View>
                {active ? (
                  <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                ) : (
                  <Ionicons name="ellipse-outline" size={21} color={theme.textMuted} />
                )}
              </Pressable>
            );
          })}
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>{needsKey ? `${meta.shortLabel} key` : 'No key needed'}</Text>
          <Text style={styles.body}>Model: {meta.model}</Text>
          {meta.keyInstructions.map((line) => (
            <Text key={line} style={styles.instruction}>
              • {line}
            </Text>
          ))}
          {meta.keyUrl ? (
            <Button
              title={`Open ${meta.shortLabel} key page`}
              variant="ghost"
              onPress={() => void openExternalUrl(meta.keyUrl ?? '')}
            />
          ) : null}

          {needsKey ? (
            <>
              <Text style={styles.keyStatus}>
                {keySaved ? 'A key is saved on this device.' : 'No key is saved yet.'}
              </Text>
              <TextInput
                value={keyValue}
                onChangeText={setKeyValue}
                placeholder={keySaved ? 'Paste a new key to replace it' : meta.keyLabel ?? 'Paste your key'}
                placeholderTextColor={theme.textMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <View style={styles.actions}>
                <Button title="Save key" loading={busy} disabled={busy || !keyValue.trim()} onPress={() => void save()} />
                {keySaved ? (
                  <Button title="Remove key" variant="danger" disabled={busy} onPress={() => void remove()} />
                ) : null}
              </View>
            </>
          ) : null}

          <Button
            title={testing ? 'Testing…' : 'Test connection'}
            variant="secondary"
            loading={testing}
            disabled={busy || testing || (needsKey && !keySaved)}
            onPress={() => void test()}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    sectionLabel: {
      color: theme.text,
      fontSize: 15,
      fontWeight: '800',
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    sectionTitle: { color: theme.text, fontSize: 15, fontWeight: '800', marginBottom: spacing.sm },
    body: { color: theme.textMuted, fontSize: 12, lineHeight: 18, marginBottom: spacing.sm },
    instruction: { color: theme.textMuted, fontSize: 12, lineHeight: 17, marginBottom: 4 },
    providerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    providerRowActive: {
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
    },
    providerName: { color: theme.text, fontSize: 14, fontWeight: '800' },
    providerDescription: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
    keyStatus: { color: theme.text, fontSize: 12, fontWeight: '700', marginTop: spacing.sm },
    input: {
      minHeight: 46,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      backgroundColor: theme.background,
      color: theme.text,
      paddingHorizontal: spacing.md,
      marginTop: spacing.sm,
      fontFamily: 'monospace',
    },
    actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  });
}
