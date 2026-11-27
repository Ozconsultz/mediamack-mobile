import { useEffect, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { useAppTheme, radius, spacing } from '@/theme';
import { downloadAndInstallApk, getLatestRelease, isNewerVersion } from '@/lib/updates';
import type { GithubRelease } from '@/lib/types';
import { Button } from './ui';

export function UpdatePrompt() {
  const theme = useAppTheme();
  const [release, setRelease] = useState<GithubRelease | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const styles = makeStyles(theme);

  useEffect(() => {
    let active = true;
    getLatestRelease().then((latest) => {
      if (!active || !latest || !isNewerVersion(latest.version) || !latest.apkUrl) return;
      setRelease(latest);
      setVisible(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const install = async () => {
    if (!release?.apkUrl) return;
    setBusy(true);
    setError('');
    try {
      await downloadAndInstallApk(release.apkUrl, setProgress);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Install could not be started.');
      setBusy(false);
    }
  };

  if (!release || !visible) return null;

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Version {release.version} is ready</Text>
          <Text style={styles.subtitle}>Install the latest signed APK to get new features and fixes.</Text>
          {release.notes ? (
            <ScrollView style={styles.notes}>
              <Text style={styles.notesText}>{release.notes}</Text>
            </ScrollView>
          ) : null}
          {busy ? <Text style={styles.progress}>Downloading… {Math.round(progress * 100)}%</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={busy ? 'Installing…' : 'Download & install'} onPress={install} loading={busy} />
          <Button
            title="Open release page"
            variant="secondary"
            onPress={() => {
              if (release.htmlUrl) void openBrowserAsync(release.htmlUrl);
            }}
          />
          <Button title="Later" variant="ghost" onPress={() => setVisible(false)} />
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
    progress: { color: theme.primary, fontWeight: '600' },
    error: { color: theme.danger, fontSize: 13 },
  });
}
