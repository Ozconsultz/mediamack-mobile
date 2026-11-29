import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useServer } from '@/context/ServerContext';
import { SITE_URL } from '@/config';
import {
  clearPendingAuthCallbacks,
  publishAuthCallbackUrl,
  subscribeAuthCallbacks,
} from '@/lib/authCallback';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { ApiError } from '@/lib/http';
import {
  clearAuthState,
  isAuthCallbackStateValid,
  isProviderConfigured,
  labelFor,
  OAUTH_REDIRECT_URI,
  requestEmailOtp,
  startProviderHandoff,
  startSocialAuth,
  verifyEmailOtp,
  type AuthCallbackResult,
  type OAuthProvider,
  type UnifiedAuthProvider,
} from '@/lib/unifiedAuth';
import { radius, spacing, useAppTheme } from '@/theme';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ next?: string }>();
  const router = useRouter();
  const { signIn, completeSession, completeProviderSignIn } = useAuth();
  const { capabilities, loading: detecting, status: serverStatus, refresh: refreshServer } = useServer();
  const theme = useAppTheme();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);
  const handledRef = useRef(false);
  const activeProviderRef = useRef<OAuthProvider | null>(null);
  const styles = makeStyles(theme);
  const detected = serverStatus === 'detected';
  const canUsePluginLogin = capabilities.tokenAuth;
  // Last successful capabilities are persisted. Only a confirmed plugin-free
  // site may show the Application Password form; unknown/failed checks never do.
  const showCredentials = detected || canUsePluginLogin;
  const tokenMode = canUsePluginLogin || !detected;
  const next = decode(params.next);
  const remoteAuth = capabilities.config?.auth;
  const providerReady = (provider: UnifiedAuthProvider): boolean => {
    const flag = capabilities.config?.features?.[provider];
    if (typeof flag === 'boolean' && !flag) return false;

    // Passkey and Telegram are only real handoffs when the site supplies a
    // usable URL. A configured flag without a URL must never look available.
    if (provider === 'passkey' || provider === 'telegram') {
      const url = remoteAuth?.[provider]?.url;
      if (url) return Boolean(safeWebUrl(url));
      if (typeof flag === 'boolean') return false;
      return isProviderConfigured(provider);
    }

    if (provider === 'google' || provider === 'linkedin') {
      if (typeof flag === 'boolean') return flag;
      return isProviderConfigured(provider);
    }
    return isProviderConfigured(provider);
  };
  const otpReady = capabilities.config?.features?.otp ?? true;

  /** Completes at most one callback per attempt and reports every failure. */
  const finishCallback = useCallback(
    (result: AuthCallbackResult) => {
      if (handledRef.current) return;
      handledRef.current = true;
      const label = activeProviderRef.current ? labelFor(activeProviderRef.current) : 'Sign in';

      if (result.error) {
        Alert.alert(`${label} failed`, result.message ?? 'Please try again.');
        return;
      }
      if (!isAuthCallbackStateValid(result)) {
        Alert.alert(
          `${label} failed`,
          'The sign-in response could not be verified. Please try again.',
        );
        return;
      }

      const { token, user, refreshToken, mode } = result;
      if (!token || !user) {
        Alert.alert(
          `${label} failed`,
          'The site did not return a signed-in session. Please try again.',
        );
        return;
      }

      void (async () => {
        try {
          await completeProviderSignIn(token, user, mode ?? 'token', refreshToken ?? '');
          router.replace(next || '/(tabs)/profile');
        } catch (error) {
          Alert.alert(`${label} failed`, error instanceof Error ? error.message : 'Please try again.');
        } finally {
          inFlightRef.current = false;
          setBusy(false);
        }
      })();
    },
    [completeProviderSignIn, next, router],
  );

  // Callbacks can also arrive through Linking while this screen is mounted
  // (for example a passkey or Telegram handoff) or before it mounts (pending).
  useEffect(() => {
    return subscribeAuthCallbacks((result) => {
      if (!inFlightRef.current) finishCallback(result);
    });
  }, [finishCallback]);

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
    const url = provider === 'passkey' ? remoteAuth?.passkey?.url : remoteAuth?.telegram?.url;
    if (!providerReady(provider) || !url) {
      Alert.alert(
        `${labelFor(provider)} not configured`,
        `This sign-in option is not enabled on the Mediamack website.`,
      );
      return;
    }
    setBusy(true);
    clearPendingAuthCallbacks();
    clearAuthState();
    handledRef.current = false;
    activeProviderRef.current = null;
    try {
      const opened = await startProviderHandoff(provider, url);
      if (!opened) Alert.alert('Could not open sign in', 'The sign in page could not be opened.');
    } finally {
      setBusy(false);
    }
  };

  const startOAuth = async (provider: OAuthProvider) => {
    if (!providerReady(provider)) {
      Alert.alert(
        `${labelFor(provider)} not available`,
        `This provider is not enabled on the Mediamack website.`,
      );
      return;
    }

    setBusy(true);
    clearPendingAuthCallbacks();
    clearAuthState();
    handledRef.current = false;
    activeProviderRef.current = provider;
    inFlightRef.current = true;
    // Subscribe before the browser opens so Linking and WebBrowser results for
    // the same URL are de-duplicated by the bus.
    const unsubscribe = subscribeAuthCallbacks((result) => {
      if (inFlightRef.current) finishCallback(result);
    });

    try {
      const authorizationUrl = await startSocialAuth(provider);
      const result = await WebBrowser.openAuthSessionAsync(authorizationUrl, OAUTH_REDIRECT_URI);
      if (result.type === 'success' && result.url) {
        publishAuthCallbackUrl(result.url);
        return;
      }
      if (!handledRef.current) {
        handledRef.current = true;
        Alert.alert(
          `${labelFor(provider)} failed`,
          'The sign-in was cancelled or could not be completed. Please try again.',
        );
      }
    } catch (error) {
      if (!handledRef.current) {
        handledRef.current = true;
        Alert.alert(
          `${labelFor(provider)} failed`,
          error instanceof Error ? error.message : 'Please try again.',
        );
      }
    } finally {
      inFlightRef.current = false;
      unsubscribe();
      setBusy(false);
    }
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

        {!showCredentials ? (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
            <Text style={styles.noteText}>
              {detecting
                ? 'Checking how this site supports sign in…'
                : 'The site connection could not be verified. Social sign-in and browsing still work; retry the check to use password sign-in.'}
            </Text>
            {!detecting ? (
              <Button
                title="Retry site check"
                variant="secondary"
                onPress={() => void refreshServer()}
              />
            ) : null}
          </View>
        ) : (
          <>
            {!tokenMode && detected ? (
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

            {!tokenMode && detected ? (
              <PressableLink
                label="Create an application password"
                onPress={() => void openExternalUrl(`${SITE_URL}/wp-admin/profile.php`)}
                style={styles.link}
              />
            ) : null}

            <Button
              title={detecting && !canUsePluginLogin ? 'Checking site…' : 'Sign in with email'}
              onPress={submit}
              loading={busy}
              disabled={detecting && !canUsePluginLogin ? true : busy}
            />
          </>
        )}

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

        {canUsePluginLogin && showCredentials ? (
          <PressableLink
            label="New here? Create an account"
            onPress={() => router.push('/register')}
            style={styles.link}
          />
        ) : (
          <PressableLink
            label="New here? Sign up on the website"
            onPress={() => void openExternalUrl(`${SITE_URL}/wp-login.php?action=register`)}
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
      disabled={disabled || !configured}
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
