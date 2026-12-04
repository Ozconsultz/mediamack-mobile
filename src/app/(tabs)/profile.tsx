import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { APP_VERSION, SITE_URL } from '@/config';
import { useUpdate } from '@/context/UpdateContext';
import { openExternalUrl } from '@/lib/browser';
import { tawkToChatUrl } from '@/lib/tawkto';
import { spacing, useAppTheme } from '@/theme';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { capabilities } = useServer();
  const { check } = useUpdate();
  const [checking, setChecking] = useState(false);
  const styles = makeStyles(theme);

  const checkUpdates = async () => {
    setChecking(true);
    const result = await check();
    setChecking(false);
    if (result === 'offline') {
      Alert.alert('Updates', 'Could not check for updates right now.');
    } else if (result === 'up-to-date') {
      Alert.alert('You are up to date', `You are running version ${APP_VERSION}.`);
    } else if (result === 'update') {
      Alert.alert('Update available', 'The install prompt is open.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader title="Your profile" subtitle="Account and app settings" />

        <Card>
          <View style={styles.userRow}>
            <Avatar name={user?.displayName ?? 'Guest'} uri={user?.avatar} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{user?.displayName ?? 'Guest'}</Text>
              <Text style={styles.userMeta}>
                {user ? `@${user.username}` : 'Sign in to review, save and sync'}
              </Text>
            </View>
          </View>
          {user ? (
            <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
          ) : (
            <>
              <Button title="Sign in" onPress={() => router.push('/login')} />
              <View style={styles.gap} />
              <Button
                title={capabilities.registration ? 'Create an account' : 'Sign up on the website'}
                variant="secondary"
                onPress={() =>
                  capabilities.registration
                    ? router.push('/register')
                    : void openExternalUrl(`${SITE_URL}/wp-login.php?action=register`)
                }
              />
            </>
          )}
        </Card>

        <Text style={styles.section}>Your account</Text>
        <Card>
          <Row icon="chatbubble-outline" label="Messages" onPress={() =>
            user ? router.push('/messages') : router.push('/login?next=/messages')
          } />
          <Row icon="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} />
          <Row icon="help-buoy-outline" label="Review requests" onPress={() => router.push('/requests')} />
          <Row
            icon="headset-outline"
            label="Live chat"
            onPress={() => {
              if (tawkToChatUrl()) router.push('/live-chat');
              else Alert.alert('Live chat unavailable', 'Live chat is not configured in this build yet.');
            }}
          />
          <Row icon="shield-checkmark-outline" label="Report an error" onPress={() => router.push('/report-error')} />
        </Card>

        <Text style={styles.section}>App</Text>
        <Card>
          <Row icon="options-outline" label="Settings" onPress={() => router.push('/settings')} />
          <Row icon="cloud-download-outline" label="Check for updates" onPress={checkUpdates} />
          <Row icon="information-circle-outline" label="About Mediamack" onPress={() => router.push('/about')} />
          <Row icon="globe-outline" label="Open website" onPress={() => router.push('/(tabs)/site')} />
        </Card>

        <Text style={styles.version}>Mediamack for Android Â· v{APP_VERSION}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <Ionicons name={icon} size={20} color={theme.textMuted} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    userRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
    userName: { color: theme.text, fontSize: 18, fontWeight: '800' },
    userMeta: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
    gap: { height: spacing.sm },
    section: { color: theme.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.lg, marginBottom: spacing.sm },
    version: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: spacing.xl },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: theme.border },
    rowLabel: { color: theme.text, marginLeft: spacing.md, fontSize: 15, flex: 1 },
  });
}
