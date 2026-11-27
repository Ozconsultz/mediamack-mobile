import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/http';
import { spacing, useAppTheme } from '@/theme';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ next?: string }>();
  const router = useRouter();
  const { signIn } = useAuth();
  const theme = useAppTheme();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(theme);

  const submit = async () => {
    if (!identifier.trim() || !password) {
      Alert.alert('Missing details', 'Enter your username or email and password.');
      return;
    }
    setBusy(true);
    try {
      await signIn(identifier.trim(), password);
      const next = decode(params.next);
      router.replace(next || '/(tabs)/profile');
    } catch (error) {
      Alert.alert('Sign in failed', error instanceof ApiError ? error.message : 'Please check your details and try again.');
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
        <Text style={styles.subtitle}>Sign in to review, save and sync your activity.</Text>

        <Text style={styles.label}>Username or email</Text>
        <TextInput
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          style={styles.input}
          placeholder="you@example.com"
          placeholderTextColor={theme.textMuted}
        />
        <Text style={styles.label}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
          placeholder="Your password"
          placeholderTextColor={theme.textMuted}
        />

        <Button title="Sign in" onPress={submit} loading={busy} />
        <Pressable onPress={() => router.push('/register')} style={styles.link}>
          <Text style={styles.linkText}>New here? Create an account</Text>
        </Pressable>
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
    label: { color: theme.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    input: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: spacing.md, minHeight: 48, color: theme.text },
    link: { alignSelf: 'center', padding: spacing.lg },
    linkText: { color: theme.primary, fontWeight: '700' },
  });
}
