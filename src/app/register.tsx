import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { SITE_URL } from '@/config';
import { openExternalUrl } from '@/lib/browser';
import { ApiError } from '@/lib/http';
import { spacing, useAppTheme } from '@/theme';

export default function RegisterScreen() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { capabilities, loading: detecting, status: serverStatus, refresh: refreshServer } = useServer();
  const theme = useAppTheme();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(theme);

  const submit = async () => {
    if (!username.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Check your details', 'Use a username, email and a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await signUp({ username: username.trim(), email: email.trim(), password });
      router.replace('/(tabs)/profile');
    } catch (error) {
      Alert.alert('Registration failed', error instanceof ApiError || error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (detecting) {
    return (
      <SafeAreaView style={styles.safe}>
        <Text style={styles.centered}>Checking site featuresâ€¦</Text>
      </SafeAreaView>
    );
  }

  if (!capabilities.registration) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </Pressable>
          <Card>
            <Text style={styles.title}>Sign up on the website</Text>
            <Text style={styles.subtitle}>
              {serverStatus === 'detected'
                ? 'In-app registration needs the optional mobile plugin, which is not active right now. Create your account on the website, then sign in here.'
                : 'The site connection could not be verified right now. Retry the check, or create your account on the website.'}
            </Text>
            {serverStatus !== 'detected' ? (
              <Button title="Retry site check" variant="secondary" onPress={() => void refreshServer()} />
            ) : null}
            <Button title="Open sign-up page" onPress={() => void openExternalUrl(`${SITE_URL}/wp-login.php?action=register`)} />
            <View style={styles.gap} />
            <Button title="Back to sign in" variant="secondary" onPress={() => router.replace('/login')} />
          </Card>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </Pressable>
        <Text style={styles.title}>Join Mediamack</Text>
        <Text style={styles.subtitle}>Share your reviews and keep them synced across devices.</Text>

        <Text style={styles.label}>Username</Text>
        <TextInput value={username} onChangeText={setUsername} autoCapitalize="none" style={styles.input} placeholder="yourname" placeholderTextColor={theme.textMuted} />
        <Text style={styles.label}>Email</Text>
        <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={styles.input} placeholder="you@example.com" placeholderTextColor={theme.textMuted} />
        <Text style={styles.label}>Password</Text>
        <TextInput value={password} onChangeText={setPassword} secureTextEntry style={styles.input} placeholder="At least 8 characters" placeholderTextColor={theme.textMuted} />

        <Button title="Create account" onPress={submit} loading={busy} />
        <Pressable onPress={() => router.push('/login')} style={styles.link}>
          <Text style={styles.linkText}>Already have an account? Sign in</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    centered: { color: theme.textMuted, textAlign: 'center', marginTop: spacing.xxl },
    back: { paddingVertical: spacing.md, alignSelf: 'flex-start' },
    title: { color: theme.text, fontSize: 28, fontWeight: '800', marginTop: spacing.md },
    subtitle: { color: theme.textMuted, fontSize: 14, marginTop: spacing.sm, marginBottom: spacing.xl, lineHeight: 20 },
    label: { color: theme.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: spacing.md, minHeight: 48, color: theme.text },
    link: { alignSelf: 'center', padding: spacing.lg },
    linkText: { color: theme.primary, fontWeight: '700' },
    gap: { height: spacing.sm },
  });
}
