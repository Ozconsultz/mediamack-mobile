import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ResponseType, useAuthRequest } from 'expo-auth-session';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { SITE_URL } from '@/config';
import { ApiError } from '@/lib/http';
import {
  isProviderConfigured,
  labelFor,
  OAUTH_CLIENT_IDS,
  OAUTH_DISCOVERY,
  OAUTH_REDIRECT_URI,
  OAUTH_SCOPES,
  requestEmailOtp,
  startProviderHandoff,
  verifyEmailOtp,
  type OAuthProvider,
  type UnifiedAuthProvider,
} from '@/lib/unifiedAuth';
import { radius, spacing, useAppTheme } from '@/theme';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ next?: string }>();
  const router = useRouter();
  const { signIn, signInWithProvider, completeSession } = useAuth();
  const { capabilities, loading: detecting } = useServer();
  const theme = useAppTheme();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const styles = makeStyles(theme);
  const tokenMode = capabilities.tokenAuth;
  const next = decode(params.next);
  const remoteAuth = capabilities.config?.auth;
  const googleClientId = remoteAuth?.google?.clientId || OAUTH_CLIENT_IDS.google;
  const linkedinClientId = remoteAuth?.linkedin?.clientId || OAUTH_CLIENT_IDS.linkedin;
  const providerReady = (provider: UnifiedAuthProvider) => {
    const flag = capabilities.config?.features?.[provider];
    if (typeof flag === 'boolean') return flag;
    return isProviderConfigured(provider);
  };
  const otpReady = capabilities.config?.features?.otp ?? true;

  const [googleRequest, googleResponse, promptGoogle] = useAuthRequest(
    {
      clientId: googleClientId || 'unconfigured',
      redirectUri: OAUTH_REDIRECT_URI,
      scopes: OAUTH_SCOPES.google,
      responseType: ResponseType.Code,
      usePKCE: true,
    },
    OAUTH_DISCOVERY.google,
  );
  const [linkedinRequest, linkedinResponse, promptLinkedin] = useAuthRequest(
    {
      clientId: linkedinClientId || 'unconfigured',
      redirectUri: OAUTH_REDIRECT_URI,
      scopes: OAUTH_SCOPES.linkedin,
      responseType: ResponseType.Code,
      usePKCE: false,
    },
    OAUTH_DISCOVERY.linkedin,
  );

  const finishProvider = useCallback(
    async (provider: UnifiedAuthProvider, credential?: string | Record<string, unknown>) => {
      setBusy(true);
      try {
        await signInWithProvider(provider, credential);
        router.replace(next || '/(tabs)/profile');
      } catch (error) {
        Alert.alert(
          `${labelFor(provider)} sign in failed`,
          error instanceof ApiError || error instanceof Error
            ? error.message
            : 'Please try again.',
        );
      } finally {
        setBusy(false);
      }
    },
    [next, router, signInWithProvider],
  );

  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const code = googleResponse.params.code;
    if (code) {
      void finishProvider('google', {
        code,
        codeVerifier: googleRequest?.codeVerifier ?? null,
        redirectUri: OAUTH_REDIRECT_URI,
      });
    }
  }, [googleResponse, googleRequest?.codeVerifier, finishProvider]);

  useEffect(() => {
    if (linkedinResponse?.type !== 'success') return;
    const code = linkedinResponse.params.code;
    if (code) {
      void finishProvider('linkedin', {
        code,
        redirectUri: OAUTH_REDIRECT_URI,
      });
    }
  }, [linkedinResponse, linkedinRequest, finishProvider]);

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
      router.replace(next || '/(tabs)/profile');
    } catch (error) {
      Alert.alert(
        'Sign in failed',
        error instanceof ApiError || error instanceof Error
          ? error.message
          : 'Please check your details and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async () => {
    if (!otpEmail.trim()) {
      Alert.alert('Email required', 'Enter your email address to receive a sign-in code.');
      return;
    }
    setBusy(true);
    try {
      const result = await requestEmailOtp(otpEmail);
      setOtpSent(true);
      Alert.alert('Code sent', result.message ?? 'Check your inbox for the six-digit code.');
    } catch (error) {
      Alert.alert('Could not send code', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async () => {
    if (!otpEmail.trim() || otpCode.trim().length < 6) {
      Alert.alert('Code required', 'Enter the six-digit code from your email.');
      return;
    }
    setBusy(true);
    try {
      const session = await verifyEmailOtp(otpEmail, otpCode);
      completeSession(session.user, session.mode);
      router.replace(next || '/(tabs)/profile');
    } catch (error) {
      Alert.alert('Sign in failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const startHandoff = async (provider: 'passkey' | 'telegram') => {
    if (!isProviderConfigured(provider)) {
      Alert.alert(
        `${labelFor(provider)} not configured`,
        `Add the ${labelFor(provider)} handoff URL to your build environment to enable this option.`,
      );
      return;
    }
    setBusy(true);
    try {
      const url = provider === 'passkey' ? remoteAuth?.passkey?.url : remoteAuth?.telegram?.url;
      const opened = await startProviderHandoff(provider, url);
      if (!opened) Alert.alert('Could not open sign in', 'The sign in page could not be opened.');
    } finally {
      setBusy(false);
    }
  };

  const startOAuth = (provider: OAuthProvider) => {
    if (!isProviderConfigured(provider)) {
      Alert.alert(
        `${labelFor(provider)} not configured`,
        `Add the ${labelFor(provider)} client ID to your build environment to enable this option.`,
      );
      return;
    }
    (provider === 'google' ? promptGoogle : promptLinkedin)();
  };

  const anyProviderConfigured =
    providerReady('google') ||
    providerReady('linkedin') ||
    providerReady('passkey') ||
    providerReady('telegram');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader title="Welcome back" subtitle="Sign in to review, save and sync" showBack />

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
          <PressableLink
            label="Create an application password"
            onPress={() => void Linking.openURL(`${SITE_URL}/wp-admin/profile.php`)}
            style={styles.link}
          />
        ) : null}

        <Button
          title={detecting ? 'Checking site…' : 'Sign in with email'}
          onPress={submit}
          loading={busy}
          disabled={detecting || busy}
        />

        {otpReady ? (
          <View style={styles.otpBlock}>
            <PressableLink
              label={otpMode ? 'Use your password instead' : 'Sign in with a one-time code'}
              onPress={() => setOtpMode((value) => !value)}
              style={styles.link}
            />
            {otpMode ? (
              <>
                {!otpSent ? (
                  <>
                    <Text style={styles.label}>Email address</Text>
                    <TextInput
                      value={otpEmail}
                      onChangeText={setOtpEmail}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      style={styles.input}
                      placeholder="you@example.com"
                      placeholderTextColor={theme.textMuted}
                    />
                    <Button
                      title="Send sign-in code"
                      variant="secondary"
                      onPress={() => void sendOtp()}
                      loading={busy}
                      disabled={busy}
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.label}>Six-digit code sent to {otpEmail}</Text>
                    <TextInput
                      value={otpCode}
                      onChangeText={setOtpCode}
                      keyboardType="number-pad"
                      maxLength={6}
                      style={styles.input}
                      placeholder="000000"
                      placeholderTextColor={theme.textMuted}
                    />
                    <Button
                      title="Verify and sign in"
                      onPress={() => void verifyOtp()}
                      loading={busy}
                      disabled={busy}
                    />
                    <PressableLink
                      label="Send a new code"
                      onPress={() => void sendOtp()}
                      style={styles.link}
                    />
                  </>
                )}
              </>
            ) : null}
          </View>
        ) : null}

        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orText}>or continue with</Text>
          <View style={styles.orLine} />
        </View>

        <ProviderButton
          label="Google"
          icon="logo-google"
          configured={providerReady('google')}
          disabled={busy}
          onPress={() => startOAuth('google')}
        />
        <ProviderButton
          label="LinkedIn"
          icon="logo-linkedin"
          configured={providerReady('linkedin')}
          disabled={busy}
          onPress={() => startOAuth('linkedin')}
        />
        <ProviderButton
          label="Passkey"
          icon="finger-print"
          configured={providerReady('passkey')}
          disabled={busy}
          onPress={() => void startHandoff('passkey')}
        />
        <ProviderButton
          label="Telegram"
          icon="paper-plane"
          configured={providerReady('telegram')}
          disabled={busy}
          onPress={() => void startHandoff('telegram')}
        />

        {!anyProviderConfigured ? (
          <Text style={styles.hint}>
            Social, passkey and Telegram sign-in become active once the server provider credentials
            are configured.
          </Text>
        ) : null}

        {tokenMode ? (
          <PressableLink
            label="New here? Create an account"
            onPress={() => router.push('/register')}
            style={styles.link}
          />
        ) : (
          <PressableLink
            label="New here? Sign up on the website"
            onPress={() => void Linking.openURL(`${SITE_URL}/wp-login.php?action=register`)}
            style={styles.link}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function PressableLink({
  label,
  onPress,
  style,
}: {
  label: string;
  onPress: () => void;
  style?: object;
}) {
  const theme = useAppTheme();
  return (
    <Pressable onPress={onPress} style={style}>
      <Text style={{ color: theme.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

function ProviderButton({
  label,
  icon,
  configured,
  disabled,
  onPress,
}: {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  configured: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.provider,
        { opacity: disabled || !configured ? 0.5 : pressed ? 0.75 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Continue with ${label}`}
    >
      <Ionicons name={icon} size={19} color={theme.text} />
      <Text style={styles.providerText}>Continue with {label}</Text>
      {!configured ? <Ionicons name="lock-closed-outline" size={14} color={theme.textMuted} /> : null}
    </Pressable>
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
    note: {
      flexDirection: 'row',
      gap: spacing.sm,
      backgroundColor: theme.surfaceAlt,
      borderRadius: 12,
      padding: spacing.md,
      marginBottom: spacing.lg,
    },
    noteText: { flex: 1, color: theme.textMuted, fontSize: 13, lineHeight: 19 },
    label: { color: theme.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 12,
      paddingHorizontal: spacing.md,
      minHeight: 48,
      color: theme.text,
    },
    link: { alignSelf: 'center', padding: spacing.md },
    otpBlock: { marginTop: spacing.xs, marginBottom: spacing.xs },
    orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.lg },
    orLine: { flex: 1, height: 1, backgroundColor: theme.border },
    orText: { color: theme.textMuted, fontSize: 12 },
    provider: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 48,
      paddingHorizontal: spacing.md,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.md,
      marginBottom: spacing.sm,
    },
    providerText: { color: theme.text, fontSize: 14, fontWeight: '700', flex: 1 },
    hint: {
      color: theme.textMuted,
      fontSize: 12,
      lineHeight: 18,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });
}
