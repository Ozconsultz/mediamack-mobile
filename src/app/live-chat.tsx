import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AndroidWebView from 'react-native-webview/lib/WebView.android';
import type { WebViewNavigation } from 'react-native-webview';
import { AppHeader } from '@/components/AppHeader';
import { Button, EmptyState } from '@/components/ui';
import { openExternalUrl } from '@/lib/browser';
import { tawkToChatUrl } from '@/lib/tawkto';
import { spacing, useAppTheme } from '@/theme';

export default function LiveChatScreen() {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const url = useMemo(() => tawkToChatUrl(), []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [reloadKey, setReloadKey] = useState(0);

  const handleNavigation = useCallback((request: WebViewNavigation) => {
    let destination: URL;
    try {
      destination = new URL(request.url);
    } catch {
      return false;
    }

    if (destination.protocol === 'https:' && isTawkHost(destination.hostname)) return true;
    if (destination.protocol === 'about:' && destination.href === 'about:blank') return true;
    if (destination.protocol === 'https:') void openExternalUrl(destination.toString());
    return false;
  }, []);

  if (!url) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <AppHeader title="Live chat" subtitle="Mediamack support" showBack />
        <EmptyState
          title="Live chat unavailable"
          message="Live chat is not configured in this build. You can send an error report from your profile."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title="Live chat"
        subtitle="Chat with Mediamack support"
        showBack
        actions={
          <Button
            title="Open externally"
            variant="ghost"
            onPress={() => void openExternalUrl(url)}
          />
        }
      />
      <View style={styles.webViewWrap}>
        <AndroidWebView
          key={reloadKey}
          source={{ uri: url }}
          style={styles.webView}
          originWhitelist={['https://*']}
          javaScriptEnabled
          domStorageEnabled
          thirdPartyCookiesEnabled
          setSupportMultipleWindows={false}
          mixedContentMode="never"
          onShouldStartLoadWithRequest={handleNavigation}
          onLoadStart={() => {
            setLoading(true);
            setError(undefined);
          }}
          onLoadEnd={() => setLoading(false)}
          onError={(event) => {
            setLoading(false);
            setError(event.nativeEvent.description || 'The chat page could not be loaded.');
          }}
          onHttpError={(event) => {
            if (event.nativeEvent.statusCode >= 400) {
              setLoading(false);
              setError(`The chat service returned HTTP ${event.nativeEvent.statusCode}.`);
            }
          }}
        />
        {loading && !error ? (
          <View pointerEvents="none" style={styles.loading}>
            <Text style={styles.loadingText}>Connecting to live chat…</Text>
          </View>
        ) : null}
        {error ? (
          <View style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
            <Button title="Retry" onPress={() => setReloadKey((key) => key + 1)} />
            <Button title="Open in browser" variant="secondary" onPress={() => void openExternalUrl(url)} />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function isTawkHost(hostname: string): boolean {
  return /(^|\.)tawk\.(to|io|link)$/i.test(hostname);
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    webViewWrap: { flex: 1, position: 'relative' },
    webView: { flex: 1, backgroundColor: theme.background },
    loading: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.background,
    },
    loadingText: { color: theme.textMuted, fontSize: 14 },
    error: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      padding: spacing.lg,
      backgroundColor: theme.background,
    },
    errorText: { color: theme.textMuted, textAlign: 'center', marginBottom: spacing.sm },
  });
}
