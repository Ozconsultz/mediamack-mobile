import { useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { SITE_URL } from '@/config';
import { ApiError } from '@/lib/http';
import { spacing, useAppTheme } from '@/theme';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ next?: string }>();
  const router = useRouter();
  const { signIn } = useAuth();
  const { capabilities, loading: detecting } = useServer();
  const theme = useAppTheme();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(theme);
  const tokenMode = capabilities.tokenAuth;

  const submit = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert(
        'Missing details',
        tokenMode
          ? 'Enter your username or email and password.'
          : 'Enter your username and an application password.',
      );
      return;
    }
    setBusy(true);
    try {
      await signIn(identifier.trim(), password);
      const next = decode(params.next);
      router.replace(next || '/(tabs)/profile');
    } catch (error) {
      Alert.alert('Sign in failed', error instanceof ApiError || error instanceof Error ? error.message : 'Please check your details and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </Pressable>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>
          {tokenMode
            ? 'Sign in to review, save and sync your activity.'
            : 'Sign in with a WordPress application password to review and sync your activity.'}
        </Text>

        {!tokenMode && !detecting ? (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
            <Text style={styles.noteText}>
              {capabilities.applicationPasswords
                ? 'Open your WordPress profile, add an Application Password, then paste it below. Your regular site password will not work here.'
                : 'Application Passwords are disabled on this site. You can still browse and use the full website tab.'}
            </Text>
          </View>
        ) : null}

        <Text style={styles.label}>{tokenMode ? 'Username or email' : 'Username'}</Text>
        <TextInput
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={tokenMode ? 'email-address' : 'default'}
          style={styles.input}
          placeholder={tokenMode ? 'you@example.com' : 'yourname'}
          placeholderTextColor={theme.textMuted}
        />
        <Text style={styles.label}>{tokenMode ? 'Password' : 'Application password'}</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
          placeholder={tokenMode ? 'Your password' : 'xxxx xxxx xxxx xxxx'}
          placeholderTextColor={theme.textMuted}
        />

        {!tokenMode ? (
          <Pressable
            onPress={() => void Linking.openURL(`${SITE_URL}/wp-admin/profile.php`)}
            style={styles.link}
          >
            <Text style={styles.linkText}>Create an application password</Text>
          </Pressable>
        ) : null}

        <Button
          title={detecting ? 'Checking site…' : 'Sign in'}
          onPress={submit}
          loading={busy}
          disabled={detecting}
        />

        {tokenMode ? (
          <Pressable onPress={() => router.push('/register')} style={styles.link}>
            <Text style={styles.linkText}>New here? Create an account</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void Linking.openURL(`${SITE_URL}/wp-login.php?action=register`)}
            style={styles.link}
          >
            <Text style={styles.linkText}>New here? Sign up on the website</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function decode(value?: string): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    back: { paddingVertical: spacing.md, alignSelf: 'flex-start' },
    title: { color: theme.text, fontSize: 28, fontWeight: '800', marginTop: spacing.md },
    subtitle: { color: theme.textMuted, fontSize: 14, marginTop: spacing.sm, marginBottom: spacing.xl },
    note: { flexDirection: 'row', gap: spacing.sm, backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: spacing.md, marginBottom: spacing.lg },
    noteText: { flex: 1, color: theme.textMuted, fontSize: 13, lineHeight: 19 },
    label: { color: theme.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: spacing.md, minHeight: 48, color: theme.text },
    link: { alignSelf: 'center', padding: spacing.md },
    linkText: { color: theme.primary, fontWeight: '700' },
  });
}
