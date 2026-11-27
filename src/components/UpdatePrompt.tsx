import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { useAppTheme, radius, spacing } from '@/theme';
import { useUpdate } from '@/context/UpdateContext';
import { Button } from './ui';

export function UpdatePrompt() {
  const theme = useAppTheme();
  const { status, release, error, downloaded, visible, check, install, dismiss } = useUpdate();
  const styles = makeStyles(theme);

  const shown = status === 'ready' || status === 'error' || status === 'installing';
  if (!visible || !release || !shown) return null;

  const busy = status === 'installing';

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Version {release.version} is ready</Text>
          <Text style={styles.subtitle}>
            {downloaded
              ? 'The signed APK has been downloaded. Android will ask you to confirm the installation.'
              : 'Download the latest signed APK to get new features and fixes.'}
          </Text>
          {release.notes ? (
            <ScrollView style={styles.notes}>
              <Text style={styles.notesText}>{release.notes}</Text>
            </ScrollView>
          ) : null}
          {status === 'error' && error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title={busy ? 'Installing…' : downloaded ? 'Install now' : 'Download & install'}
            onPress={() => void (downloaded ? install() : check())}
            loading={busy}
          />
          <Button
            title="Open release page"
            variant="secondary"
            onPress={() => {
              if (release.htmlUrl) void openBrowserAsync(release.htmlUrl);
            }}
          />
          <Button title="Later" variant="ghost" onPress={dismiss} />
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)', padding: spacing.md },
    card: { backgroundColor: theme.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
    title: { color: theme.text, fontSize: 20, fontWeight: '800' },
    subtitle: { color: theme.textMuted, fontSize: 14 },
    notes: { maxHeight: 140, backgroundColor: theme.surfaceAlt, borderRadius: radius.sm, padding: spacing.sm },
    notesText: { color: theme.textMuted, fontSize: 13 },
    error: { color: theme.danger, fontSize: 13 },
  });
}
