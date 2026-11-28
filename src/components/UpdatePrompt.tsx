import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { useAppTheme, radius, spacing } from '@/theme';
import { useUpdate } from '@/context/UpdateContext';
import { Button } from './ui';

export function UpdatePrompt() {
  const theme = useAppTheme();
  const { status, release, error, progress, downloaded, visible, check, install, dismiss } =
    useUpdate();
  const styles = makeStyles(theme);

  const downloading = status === 'downloading';
  const installing = status === 'installing';
  const shown = downloading || status === 'ready' || status === 'error' || installing;
  if (!visible || !release || !shown) return null;

  const percent = Math.round(progress * 100);
  const title = downloading
    ? `Downloading v${release.version}`
    : installing
      ? `Installing v${release.version}`
      : `Version ${release.version} is ready`;
  const subtitle = downloading
    ? 'The signed APK is downloading in the background. Keep the app open until it finishes.'
    : downloaded
      ? 'The signed APK has been downloaded. Android will ask you to confirm the installation.'
      : 'Download the latest signed APK to get new features and fixes.';

  return (
    <Modal visible transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          {downloading ? (
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${percent}%` }]} />
              </View>
              <Text style={styles.progressText}>{percent}%</Text>
            </View>
          ) : null}

          {release.notes && !downloading ? (
            <ScrollView style={styles.notes}>
              <Text style={styles.notesText}>{release.notes}</Text>
            </ScrollView>
          ) : null}
          {status === 'error' && error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            title={
              downloading
                ? `Downloading… ${percent}%`
                : installing
                  ? 'Installing…'
                  : downloaded
                    ? 'Install now'
                    : 'Download & install'
            }
            onPress={() => void (downloaded ? install() : check())}
            loading={downloading || installing}
            disabled={downloading}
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
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0,0,0,0.45)',
      padding: spacing.md,
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      gap: spacing.sm,
    },
    title: { color: theme.text, fontSize: 20, fontWeight: '800' },
    subtitle: { color: theme.textMuted, fontSize: 14 },
    progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    progressTrack: {
      flex: 1,
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.surfaceAlt,
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 4, backgroundColor: theme.primary },
    progressText: { color: theme.community, fontSize: 12, fontWeight: '800', width: 38, textAlign: 'right' },
    notes: {
      maxHeight: 140,
      backgroundColor: theme.surfaceAlt,
      borderRadius: radius.sm,
      padding: spacing.sm,
    },
    notesText: { color: theme.textMuted, fontSize: 13 },
    error: { color: theme.danger, fontSize: 13 },
  });
}
