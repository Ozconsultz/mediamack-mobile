import { useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, EmptyState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { APP_VERSION } from '@/config';
import { tawkToChatUrl } from '@/lib/tawkto';
import { submitErrorReport, type ErrorReportCategory } from '@/lib/support';
import { spacing, useAppTheme } from '@/theme';

const CATEGORY_LABELS: Record<ErrorReportCategory, string> = {
  bug: 'Bug',
  crash: 'Crash',
  feature: 'Feature',
  content: 'Content',
  other: 'Other',
};

const CATEGORY_ORDER: ErrorReportCategory[] = ['bug', 'crash', 'feature', 'content', 'other'];

export default function ReportErrorScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const [category, setCategory] = useState<ErrorReportCategory>('bug');
  const [message, setMessage] = useState('');
  const [steps, setSteps] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      Alert.alert('Details required', 'Describe what happened before sending the report.');
      return;
    }
    if (trimmed.length < 10) {
      Alert.alert('Details required', 'Please add a little more detail so we can help.');
      return;
    }
    if (!user) {
      Alert.alert('Sign in required', 'Sign in with your Gistwheel account to send an error report.');
      router.push('/login?next=/report-error');
      return;
    }

    setSending(true);
    try {
      const result = await submitErrorReport({
        category,
        message: trimmed,
        steps: steps.trim() || undefined,
        appVersion: APP_VERSION,
        platform: `${Platform.OS} ${String(Platform.Version ?? '')}`.trim(),
      });
      if (result.ok && result.sent) {
        Alert.alert(
          'Report submitted',
          'The support server accepted the report, but cannot confirm inbox delivery.',
          [
            { text: 'Done', onPress: () => router.back() },
            { text: 'Email directly', onPress: () => void emailReport() },
          ],
        );
      } else {
        offerEmailFallback(
          'Report not delivered',
          'The support server could not confirm that email was sent. You can try your email app instead.',
        );
      }
    } catch (error) {
      offerEmailFallback(
        'Could not confirm delivery',
        error instanceof Error ? error.message : 'The report could not be sent. Please try again.',
      );
    } finally {
      setSending(false);
    }
  };

  const emailReport = async () => {
    const subject = `[Mediamack] ${category.toUpperCase()} report`;
    const body = [
      'Mediamack error report',
      `App version: ${APP_VERSION}`,
      `Platform: ${Platform.OS} ${String(Platform.Version ?? '')}`.trim(),
      '',
      'What happened:',
      message.trim(),
      ...(steps.trim() ? ['', 'Steps to reproduce:', steps.trim()] : []),
    ].join('\n');

    try {
      await Linking.openURL(
        `mailto:admin@gistwheel.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
      );
    } catch {
      Alert.alert(
        'Email unavailable',
        'No email app could be opened. Please try again later or contact support through live chat.',
      );
    }
  };

  const offerEmailFallback = (title: string, detail: string) => {
    Alert.alert(title, detail, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Email instead', onPress: () => void emailReport() },
    ]);
  };

  const openChat = () => {
    if (!tawkToChatUrl()) {
      Alert.alert(
        'Live chat unavailable',
        'Live chat is not configured in this build yet. Send the error report instead and the team will follow up by email.',
      );
      return;
    }
    router.push('/live-chat');
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <EmptyState
            title="Sign in required"
            message="You need a Gistwheel account to send an error report."
          />
          <Button title="Go to sign in" onPress={() => router.push('/login?next=/report-error')} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          Send a privacy-safe error report and our team will follow up by email at admin@gistwheel.com.
        </Text>

        <Card style={styles.card}>
          <Text style={styles.label}>What kind of report is this?</Text>
          <View style={styles.categoryRow}>
            {CATEGORY_ORDER.map((entry) => (
              <Chip
                key={entry}
                label={CATEGORY_LABELS[entry]}
                active={category === entry}
                onPress={() => setCategory(entry)}
              />
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.label}>What happened?</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            textAlignVertical="top"
            placeholder="Describe the error or issue…"
            placeholderTextColor={theme.textMuted}
            style={styles.input}
            maxLength={2000}
          />
          <Text style={styles.counter}>{message.length}/2000</Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.label}>Steps to reproduce (optional)</Text>
          <TextInput
            value={steps}
            onChangeText={setSteps}
            multiline
            textAlignVertical="top"
            placeholder="What did you do before the error appeared?"
            placeholderTextColor={theme.textMuted}
            style={styles.input}
            maxLength={2000}
          />
          <Text style={styles.counter}>{steps.length}/2000</Text>
        </Card>

        <Button title={sending ? 'Sending report…' : 'Send error report'} loading={sending} onPress={() => void send()} />

        <View style={styles.gap} />
        <Button title="Open live chat" variant="secondary" onPress={() => void openChat()} />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    intro: { color: theme.textMuted, fontSize: 13, lineHeight: 19, marginBottom: spacing.md },
    card: { marginBottom: spacing.md },
    label: { color: theme.text, fontSize: 13, fontWeight: '800', marginBottom: spacing.sm },
    categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      color: theme.text,
      padding: spacing.md,
      fontSize: 14,
      minHeight: 120,
    },
    counter: { color: theme.textMuted, fontSize: 11, marginTop: 4, textAlign: 'right' },
    gap: { height: spacing.sm },
  });
}
