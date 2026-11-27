import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { APP_VERSION, SITE_URL } from '@/config';
import { getLatestRelease, isNewerVersion } from '@/lib/updates';
import { spacing, useAppTheme } from '@/theme';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { capabilities } = useServer();
  const [checking, setChecking] = useState(false);
  const styles = makeStyles(theme);

  const checkUpdates = async () => {
    setChecking(true);
    const release = await getLatestRelease();
    setChecking(false);
    if (!release) {
      Alert.alert('Updates', 'Could not check for updates right now.');
      return;
    }
    Alert.alert(
      isNewerVersion(release.version) ? 'Update available' : 'You are up to date',
      isNewerVersion(release.version)
        ? `Version ${release.version} is available. You are running ${APP_VERSION}. The update prompt will also appear automatically on launch.`
        : `You are running the latest version (${APP_VERSION}).`,
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Your profile</Text>

        <Card>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={28} color={theme.primary} />
            </View>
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
                    : void Linking.openURL(`${SITE_URL}/wp-login.php?action=register`)
                }
              />
            </>
          )}
        </Card>

        <Text style={styles.section}>App</Text>
        <Card>
          <Row icon="notifications-outline" label="Notifications" onPress={() => router.push('/notifications')} />
          <Row icon="options-outline" label="Settings" onPress={() => router.push('/settings')} />
          <Row icon="cloud-download-outline" label="Check for updates" onPress={checkUpdates} />
          <Row icon="globe-outline" label="Open website" onPress={() => router.push('/(tabs)/site')} />
        </Card>

        <Text style={styles.version}>Mediamack for Android · v{APP_VERSION}</Text>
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
    title: { color: theme.text, fontSize: 26, fontWeight: '800', paddingTop: spacing.lg, paddingBottom: spacing.md },
    userRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
    avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
    userName: { color: theme.text, fontSize: 18, fontWeight: '800' },
    userMeta: { color: theme.textMuted, fontSize: 13, marginTop: 2 },
    gap: { height: spacing.sm },
    section: { color: theme.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.lg, marginBottom: spacing.sm },
    version: { color: theme.textMuted, fontSize: 12, textAlign: 'center', marginTop: spacing.xl },
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: theme.border },
    rowLabel: { color: theme.text, marginLeft: spacing.md, fontSize: 15, flex: 1 },
  });
}
