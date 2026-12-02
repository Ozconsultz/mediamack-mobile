import { useState, type ComponentProps } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { useSettings } from '@/context/SettingsContext';
import { useServer } from '@/context/ServerContext';
import { APP_VERSION } from '@/config';
import { AI_ASSIST_DISCLOSURE } from '@/lib/aiAssist';
import { AI_PROVIDERS } from '@/lib/aiKeys';
import { openExternalUrl } from '@/lib/browser';
import { GISTWHEEL_SITE_URL } from '@/lib/gistwheelFeed';
import { tawkToChatUrl } from '@/lib/tawkto';
import {
  clearDiagnostics,
  saveDiagnosticsReport,
  shareDiagnostics,
} from '@/lib/diagnostics';
import { openNotificationSettings, scheduleLocalNotificationTest } from '@/lib/notifications';
import { clearNotifications } from '@/lib/storage';
import { useUpdate } from '@/context/UpdateContext';
import { radius, spacing, useAppTheme } from '@/theme';

type StatusTone = 'good' | 'bad' | 'busy' | 'off';

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const {
    settings,
    biometricAvailable,
    pushStatus,
    pushIssue,
    pushCheckedAt,
    retryPushRegistration,
    resetPushRegistration,
    testPush,
    update,
  } = useSettings();
  const { capabilities, refresh: refreshServer } = useServer();
  const { check } = useUpdate();
  const [checking, setChecking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testingLocal, setTestingLocal] = useState(false);
  const [refreshingDiagnostics, setRefreshingDiagnostics] = useState(false);
  const [pushTestMessage, setPushTestMessage] = useState<string>();
  const [pushTestFailed, setPushTestFailed] = useState(false);

  const pushTone: StatusTone = !capabilities.push
    ? 'off'
    : pushStatus === 'ready'
      ? 'busy'
      : pushStatus === 'registering'
        ? 'busy'
        : pushStatus === 'error'
          ? 'bad'
          : 'off';

  const pushTitle =
    !capabilities.push
      ? 'Push unavailable'
      : pushStatus === 'ready'
        ? 'Device registered; delivery unverified'
        : pushStatus === 'registering'
          ? 'Registering this device…'
          : pushStatus === 'error'
            ? 'Push setup needs attention'
            : 'Push is turned off';

  const pushDetail = pushIssue
    ? pushIssue.message
    : !capabilities.push
      ? 'Requires the companion plugin on this website.'
      : pushStatus === 'ready'
        ? 'The server saved this device token. Run a remote test to check its delivery path.'
        : 'New articles and private conversation alerts.';

  const bridgeVersion = capabilities.bridge?.version
    ? ` (bridge ${capabilities.bridge.version})`
    : '';
  const receiptDiagnostics = capabilities.config?.diagnostics?.summary;
  const expoTotals = receiptDiagnostics?.expo;
  const lastExpo = receiptDiagnostics?.lastExpo;
  const receiptTotals = receiptDiagnostics?.receipts;
  const lastReceipt = receiptDiagnostics?.lastReceipt;
  const receiptChecks = receiptDiagnostics?.receiptChecks;
  const reviewEvents = receiptDiagnostics?.events;
  const relayDiagnostics = capabilities.bridge?.push?.diagnostics?.summary;
  const relayTotals = relayDiagnostics?.push;
  const lastRelay = relayDiagnostics?.lastRelay;

  const setBiometric = async (value: boolean) => {
    try {
      await update({ biometricLock: value });
    } catch (error) {
      Alert.alert('App lock unavailable', error instanceof Error ? error.message : 'Could not enable app lock.');
    }
  };

  const setAiAssist = async (value: boolean) => {
    if (value) {
      Alert.alert('AI writing assist', AI_ASSIST_DISCLOSURE, [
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

  const sendPushTest = async () => {
    setTesting(true);
    try {
      const result = await testPush();
      setPushTestFailed(result.delivery !== 'queued');
      setPushTestMessage(result.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The server could not send a test notification.';
      setPushTestFailed(true);
      setPushTestMessage(message);
      Alert.alert(
        'Test notification failed',
        message,
        [
          { text: 'Close', style: 'cancel' },
          {
            text: 'Refresh registration',
            onPress: () => void resetPushRegistration(),
          },
        ],
      );
    } finally {
      setTesting(false);
    }
  };

  const sendLocalTest = async () => {
    setTestingLocal(true);
    try {
      await scheduleLocalNotificationTest();
      Alert.alert(
        'Local notification scheduled',
        'If it appears, Android permissions and local notification display are working. This does not test Firebase or remote delivery.',
      );
    } catch (error) {
      Alert.alert(
        'Local notification failed',
        error instanceof Error ? error.message : 'Android could not schedule a local notification.',
      );
    } finally {
      setTestingLocal(false);
    }
  };

  const refreshPushDiagnostics = async () => {
    setRefreshingDiagnostics(true);
    try {
      await refreshServer();
    } finally {
      setRefreshingDiagnostics(false);
    }
  };

  const openChat = () => {
    if (!tawkToChatUrl()) {
      Alert.alert(
        'Live chat unavailable',
        'Live chat is not configured in this build yet. You can send an error report or email admin@gistwheel.com.',
      );
      return;
    }
    router.push('/live-chat');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Settings</Text>
            <Text style={styles.subtitle}>Security, alerts, updates and privacy</Text>
          </View>
        </View>

        <Card style={styles.card}>
          <SectionHeading icon="pulse-outline" title="Connection" subtitle="Live capabilities detected from the website" />
          <StatusLine label="Companion plugin" value={capabilities.plugin ? 'Connected' : 'Not detected'} ok={capabilities.plugin} />
          <StatusLine label="Push service" value={capabilities.push ? 'Available' : 'Unavailable'} ok={capabilities.push} />
          <StatusLine
            label="Cross-site messages"
            value={capabilities.memberSearch ? `Ready${bridgeVersion}` : 'Not available yet'}
            ok={capabilities.memberSearch}
          />
          <StatusLine
            label="AI writing assist"
            value={capabilities.aiAssist ? 'Available to opt in' : 'Disabled by website'}
            ok={capabilities.aiAssist}
          />
        </Card>

        <Card style={styles.card}>
          <SectionHeading icon="shield-checkmark-outline" title="Privacy" subtitle="Lock the app when it returns from the background" />
          <SettingRow
            icon="finger-print-outline"
            label="App lock"
            description={biometricAvailable ? 'Require biometrics or device passcode' : 'No biometrics configured on this device'}
            value={settings.biometricLock}
            disabled={!biometricAvailable}
            onChange={setBiometric}
          />
        </Card>

        <Card style={styles.card}>
          <SectionHeading
            icon="notifications-outline"
            title="Notifications"
            subtitle="Check device display and remote delivery separately"
          />
          <SettingRow
            icon="notifications-outline"
            label="Push notifications"
            description={pushDetail}
            value={capabilities.push && settings.notificationsEnabled}
            disabled={!capabilities.push}
            onChange={(value) => void update({ notificationsEnabled: value })}
          />
          <StatusBanner tone={pushTone} title={pushTitle} detail={pushIssue?.detail} />
          {pushStatus === 'ready' ? (
            <Text style={styles.footnote}>
              Registration only confirms the server saved this device token. It does not confirm Firebase delivery.
            </Text>
          ) : null}
          {pushTestMessage ? (
            <StatusBanner
              tone={pushTestFailed ? 'bad' : 'busy'}
              title={pushTestFailed ? 'Remote test failed' : 'Expo accepted; delivery unverified'}
              detail={pushTestMessage}
            />
          ) : null}
          {capabilities.push ? (
            <StatusBanner
              tone={lastReceipt?.code ? 'bad' : receiptTotals ? 'busy' : 'off'}
              title="Server receipt diagnostics"
              detail={
                receiptTotals
                  ? `${receiptTotals.handedOff ?? 0} handed to FCM/APNs · ${receiptTotals.rejected ?? 0} rejected · ${receiptTotals.pending ?? 0} pending. ${lastReceipt?.code ? `Latest result: ${lastReceipt.code}. ` : ''}Handoff does not confirm display.`
                  : 'No receipt results are available yet.'
              }
            />
          ) : null}
          {expoTotals ? (
            <StatusBanner
              tone={lastExpo?.code ? 'bad' : 'busy'}
              title="Expo push totals"
              detail={`${expoTotals.messagesAccepted ?? 0} messages accepted · ${expoTotals.messagesRejected ?? 0} rejected. Receipt tickets: ${expoTotals.ticketsWithReceiptId ?? 0} with IDs, ${expoTotals.ticketsMissingReceiptId ?? 0} missing IDs; ${expoTotals.receiptSchedulesAttempted ?? 0} schedules attempted, ${expoTotals.receiptSchedulesFailed ?? 0} failed. Latest result: ${lastExpo?.status ?? 'unknown'}${lastExpo?.code ? ` (${lastExpo.code})` : ''}. Companion ${receiptDiagnostics?.pluginVersion || 'version unknown'}; ${receiptChecks?.wpCronDisabled ? 'built-in WP-Cron is disabled; external cron required' : 'built-in WP-Cron enabled'}; next receipt check ${receiptChecks?.nextScheduledAt || 'not scheduled'}. These are site-wide totals, not only this device.`}
            />
          ) : null}
          {reviewEvents ? (
            <StatusBanner
              tone="busy"
              title="Website review activity"
              detail={`Reviews submitted ${reviewEvents.gwr_review_created ?? 0}, decisions ${reviewEvents.gwr_review_status_changed ?? 0}, helpful votes ${reviewEvents.gwr_review_voted ?? 0}; requests submitted ${reviewEvents.gwr_review_request_created ?? 0}, decisions ${reviewEvents.gwr_review_request_status_changed ?? 0}, upvotes ${reviewEvents.gwr_request_upvoted ?? 0}, fulfilled ${reviewEvents.gwr_request_fulfillment_changed ?? 0}; discussions ${reviewEvents.gwr_comment_created ?? 0}, replies ${reviewEvents.gwr_comment_replied ?? 0}, mentions ${reviewEvents.gwr_comment_mentioned ?? 0}, member follows ${reviewEvents.mediamack_member_followed ?? 0}. Site-wide event totals; Expo acceptance and receipt handoff are shown above.`}
            />
          ) : null}
          {relayTotals ? (
            <StatusBanner
              tone={(relayTotals.relayRejected ?? 0) > (relayTotals.relayAccepted ?? 0) ? 'bad' : 'busy'}
              title="Community activity push relay"
              detail={`${relayTotals.relayAttempts ?? 0} attempts · ${relayTotals.relayAccepted ?? 0} accepted · ${relayTotals.relayRejected ?? 0} rejected. Bridge ${capabilities.bridge?.version || 'version unknown'}; message events with missing IDs ${relayTotals.messageContextMissing ?? 0}, no recipients ${relayTotals.messageRecipientsEmpty ?? 0}; recipients ${relayTotals.recipientsSeen ?? 0} seen, ${relayTotals.recipientsMapped ?? 0} mapped, ${relayTotals.recipientsUnmapped ?? 0} unmapped. Latest result: ${lastRelay?.status ?? 'unknown'}${lastRelay?.code ? ` (${lastRelay.code})` : ''}.`}
            />
          ) : null}
          <View style={styles.actions}>
            {pushStatus === 'error' && capabilities.push ? (
              <Button title="Retry setup" variant="primary" onPress={() => void retryPushRegistration()} />
            ) : null}
            <Button title="Open notification settings" variant="secondary" onPress={() => void openNotificationSettings()} />
            {capabilities.push ? (
              <Button
                title="Refresh server diagnostics"
                variant="secondary"
                loading={refreshingDiagnostics}
                onPress={() => void refreshPushDiagnostics()}
              />
            ) : null}
            <Button
              title="Test local notification"
              variant="secondary"
              loading={testingLocal}
              onPress={() => void sendLocalTest()}
            />
            {capabilities.pushTest && pushStatus === 'ready' ? (
              <Button
                title="Test remote push"
                variant="primary"
                loading={testing}
                onPress={() => void sendPushTest()}
              />
            ) : null}
            {capabilities.push && pushStatus === 'ready' ? (
              <Button title="Refresh device registration" variant="ghost" onPress={() => void resetPushRegistration()} />
            ) : null}
          </View>
          {pushCheckedAt ? (
            <Text style={styles.footnote}>Last checked {formatTime(pushCheckedAt)}</Text>
          ) : null}
          {capabilities.push ? (
            <Text style={styles.footnote}>
              Expo recommends checking receipts after 15 minutes. WordPress Cron or an external cron runner must trigger the server check; refresh diagnostics afterward.
            </Text>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <SectionHeading icon="options-outline" title="App behaviour" subtitle="Writing help and APK updates" />
          <SettingRow
            icon="sparkles-outline"
            label="AI writing assist"
            description={
              capabilities.aiAssist
                ? `Opt-in public drafts via ${AI_PROVIDERS[settings.aiProvider].shortLabel}`
                : 'Disabled by the website configuration'
            }
            value={settings.aiAssistEnabled && capabilities.aiAssist}
            disabled={!capabilities.aiAssist}
            onChange={(value) => void setAiAssist(value)}
          />
          {settings.aiAssistEnabled && capabilities.aiAssist ? (
            <Button title="AI providers and keys" variant="ghost" onPress={() => router.push('/ai-providers')} />
          ) : null}
          <SettingRow
            icon="cloud-download-outline"
            label="Automatic updates"
            description="Downloads new APKs in the background; Android still asks you to confirm install"
            value={settings.autoUpdateEnabled}
            onChange={(value) => void update({ autoUpdateEnabled: value })}
          />
        </Card>

        <Card style={styles.card}>
          <SectionHeading icon="albums-outline" title="Ad spaces" subtitle="Native slots stay hidden until ads are configured in a signed build" />
          <Text style={styles.body}>
            {capabilities.config?.ads?.enabled
              ? 'The website is supplying ad configuration, but this build keeps native ad slots disabled. No ads are shown.'
              : 'Ads are off. No ad slot renders in this build.'}
          </Text>
        </Card>

        <Card style={styles.card}>
          <SectionHeading icon="headset-outline" title="Support" subtitle="Live help and error reports" />
          <Text style={styles.body}>
            Need help or ran into a problem? Start a live chat with the team or send a privacy-safe error report.
            If the server cannot confirm delivery, the report screen can open your email app addressed to
            admin@gistwheel.com.
          </Text>
          <View style={styles.actions}>
            <Button title="Live chat" variant="primary" onPress={() => void openChat()} />
            <Button title="Report an error" variant="secondary" onPress={() => router.push('/report-error')} />
            <Button title="Visit community" variant="ghost" onPress={() => void openExternalUrl(GISTWHEEL_SITE_URL)} />
          </View>
        </Card>

        <Card style={styles.card}>
          <SectionHeading icon="construct-outline" title="Maintenance" subtitle="Updates, local history and privacy-safe reports" />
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
          <View style={styles.gap} />
          <Text style={styles.body}>
            Diagnostics are saved or shared only when you choose. Tokens, provider keys and private message text are never included.
          </Text>
          <View style={styles.gap} />
          <Button
            title="Share diagnostics"
            variant="ghost"
            onPress={() => void shareDiagnostics().catch(() => Alert.alert('Diagnostics', 'Sharing is unavailable.'))}
          />
          <View style={styles.gap} />
          <Button
            title="Save diagnostics to file"
            variant="ghost"
            onPress={() => {
              void saveDiagnosticsReport()
                .then((uri) => Alert.alert('Saved', uri))
                .catch(() => Alert.alert('Diagnostics', 'The report could not be saved.'));
            }}
          />
          <View style={styles.gap} />
          <Button
            title="Clear diagnostics"
            variant="ghost"
            onPress={() => {
              void clearDiagnostics();
              Alert.alert('Cleared', 'Saved crash diagnostics removed.');
            }}
          />
        </Card>

        <Text style={styles.version}>Mediamack v{APP_VERSION}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function formatTime(value: string): string {
  try {
    return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return 'recently';
  }
}

function SectionHeading({
  icon,
  title,
  subtitle,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
}) {
  const theme = useAppTheme();
  return (
    <View style={stylesSection.header}>
      <View style={[stylesSection.icon, { backgroundColor: theme.surfaceAlt }]}>
        <Ionicons name={icon} size={18} color={theme.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800' }}>{title}</Text>
        {subtitle ? <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const stylesSection = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  icon: { width: 34, height: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});

function StatusLine({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  const theme = useAppTheme();
  return (
    <View style={stylesStatus.row}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'ellipse-outline'}
        size={17}
        color={ok ? theme.success : theme.textMuted}
      />
      <Text style={[stylesStatus.label, { color: theme.text }]}>{label}</Text>
      <Text style={[stylesStatus.value, { color: ok ? theme.success : theme.textMuted }]}>{value}</Text>
    </View>
  );
}

const stylesStatus = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 5 },
  label: { flex: 1, fontSize: 13, fontWeight: '600' },
  value: { fontSize: 12, fontWeight: '700', maxWidth: '52%', textAlign: 'right' },
});

function StatusBanner({ tone, title, detail }: { tone: StatusTone; title: string; detail?: string }) {
  const theme = useAppTheme();
  const color =
    tone === 'good'
      ? theme.success
      : tone === 'bad'
        ? theme.danger
        : tone === 'busy'
          ? theme.community
          : theme.textMuted;
  const icon = tone === 'good' ? 'checkmark-circle' : tone === 'bad' ? 'alert-circle' : 'information-circle-outline';

  return (
    <View style={[stylesBanner.banner, { borderColor: color, backgroundColor: theme.surfaceAlt }]}>
      <Ionicons name={icon} size={20} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={[stylesBanner.title, { color }]}>{title}</Text>
        {detail ? <Text style={[stylesBanner.detail, { color: theme.textMuted }]}>{detail}</Text> : null}
      </View>
    </View>
  );
}

const stylesBanner = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  title: { fontSize: 13, fontWeight: '800' },
  detail: { fontSize: 12, marginTop: 3, lineHeight: 17 },
});

function SettingRow({
  icon,
  label,
  description,
  value,
  disabled = false,
  onChange,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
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
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: theme.border, true: theme.primary }}
        thumbColor={value ? '#FFFFFF' : theme.surface}
      />
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
    title: { color: theme.text, fontSize: 22, fontWeight: '800' },
    subtitle: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
    card: { marginBottom: spacing.md },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
    rowLabel: { color: theme.text, fontWeight: '700', fontSize: 15 },
    rowDescription: { color: theme.textMuted, fontSize: 12, marginTop: 3, lineHeight: 17 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
    gap: { height: spacing.sm },
    body: { color: theme.textMuted, fontSize: 12, lineHeight: 18 },
    footnote: { color: theme.textMuted, fontSize: 11, marginTop: spacing.sm },
    version: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: spacing.xl },
  });
}
