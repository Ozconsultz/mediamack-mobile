import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';
import { useServer } from '@/context/ServerContext';
import { APP_VERSION } from '@/config';
import { AI_ASSIST_DISCLOSURE } from '@/lib/aiAssist';
import { openNotificationSettings } from '@/lib/notifications';
import { clearNotifications } from '@/lib/storage';
import { useUpdate } from '@/context/UpdateContext';
import { spacing, useAppTheme } from '@/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { settings, biometricAvailable, update } = useSettings();
  const { capabilities } = useServer();
  const { check } = useUpdate();
  const [checking, setChecking] = useState(false);
  const styles = makeStyles(theme);

  const setBiometric = async (value: boolean) => {
    try {
      await update({ biometricLock: value });
    } catch (error) {
      Alert.alert('App lock unavailable', error instanceof Error ? error.message : 'Could not enable app lock.');
    }
  };

  const setAiAssist = async (value: boolean) => {
    if (value) {
      Alert.alert('Free AI writing assist', AI_ASSIST_DISCLOSURE, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Enable', onPress: () => void update({ aiAssistEnabled: true }) },
      ]);
      return;
    }
    await update({ aiAssistEnabled: false });
  };

  const checkUpdates = async () => {
    setChecking(true);
    const result = await check();
    setChecking(false);
    if (result === 'offline') {
      Alert.alert('Updates', 'Could not reach GitHub right now.');
    } else if (result === 'up-to-date') {
      Alert.alert('Up to date', `You are running v${APP_VERSION}, the latest release.`);
    } else if (result === 'update') {
      Alert.alert('Update available', 'The install prompt is open.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <Text style={styles.title}>Settings</Text>
        </View>

        <Card>
          <SettingRow
            icon="finger-print-outline"
            label="App lock"
            description={biometricAvailable ? 'Require biometrics when the app returns' : 'No biometrics configured on this device'}
            value={settings.biometricLock}
            disabled={!biometricAvailable}
            onChange={setBiometric}
          />
          <SettingRow
            icon="notifications-outline"
            label="Push notifications"
            description={
              capabilities.push
                ? 'New articles and community activity'
                : 'Requires the optional mobile plugin on the website'
            }
            value={capabilities.push && settings.notificationsEnabled}
            disabled={!capabilities.push}
            onChange={(value) => void update({ notificationsEnabled: value })}
          />
          {capabilities.push && settings.notificationsEnabled ? (
            <Button
              title="Open notification settings"
              variant="ghost"
              onPress={() => void openNotificationSettings()}
            />
          ) : null}
          <SettingRow
            icon="cloud-download-outline"
            label="Automatic updates"
            description="Downloads new APKs in the background; Android still asks you to confirm install"
            value={settings.autoUpdateEnabled}
            onChange={(value) => void update({ autoUpdateEnabled: value })}
          />
          <SettingRow
            icon="sparkles-outline"
            label="AI writing assist"
            description="Opt-in drafts for topics, replies, reviews and requests; no keys, public service"
            value={settings.aiAssistEnabled}
            onChange={(value) => void setAiAssist(value)}
          />
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Ad spaces</Text>
          <Text style={styles.sectionBody}>
            {capabilities.config?.ads?.enabled
              ? 'Ad configuration is being supplied by the website. Native slots appear in Home and Reviews.'
              : 'Native ads are unavailable until the site supplies a banner/native unit ID and the APK is built with a real AdMob app ID. Without both, no ad slot is shown.'}
          </Text>
        </Card>

        <Card>
          <Button title="Check for updates" variant="secondary" loading={checking} onPress={checkUpdates} />
          <View style={styles.gap} />
          <Button
            title="Clear notification history"
            variant="ghost"
            onPress={() => {
              void clearNotifications();
              Alert.alert('Cleared', 'Notification history removed.');
            }}
          />
        </Card>

        <Text style={styles.version}>Mediamack v{APP_VERSION}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SettingRow({
  icon,
  label,
  description,
  value,
  disabled = false,
  onChange,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  description?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={21} color={theme.textMuted} />
      <View style={{ flex: 1, marginLeft: spacing.md }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <Switch value={value} disabled={disabled} onValueChange={onChange} trackColor={{ false: theme.border, true: theme.primary }} />
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    title: { color: theme.text, fontSize: 22, fontWeight: '800' },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
    rowLabel: { color: theme.text, fontWeight: '700', fontSize: 15 },
    rowDescription: { color: theme.textMuted, fontSize: 12, marginTop: 3 },
    gap: { height: spacing.sm },
    sectionTitle: { color: theme.text, fontSize: 15, fontWeight: '800', marginBottom: spacing.xs },
    sectionBody: { color: theme.textMuted, fontSize: 12, lineHeight: 18 },
    version: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: spacing.xl },
  });
}
