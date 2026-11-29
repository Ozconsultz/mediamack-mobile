import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { Button, Card } from '@/components/ui';
import { SITE_URL } from '@/config';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { radius, spacing, useAppTheme } from '@/theme';

/**
 * Native browser handoff. Sites are opened with the platform browser / in-app
 * browser tab; this screen never embeds a WebView.
 */
export default function WebScreen() {
  const params = useLocalSearchParams<{ url: string }>();
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const url = safeWebUrl(safeDecode(String(params.url ?? SITE_URL))) ?? SITE_URL;
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void openExternalUrl(url);
  }, [url]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="Open in browser" subtitle="Leaving the native app" showBack />
      <View style={styles.body}>
        <Card style={styles.card}>
          <View style={styles.icon}>
            <Ionicons name="open-outline" size={28} color={theme.community} />
          </View>
          <Text style={styles.title}>Website opened in your browser</Text>
          <Text style={styles.description} numberOfLines={3}>
            {url}
          </Text>
          <Button title="Open again" onPress={() => void openExternalUrl(url)} />
        </Card>
      </View>
    </SafeAreaView>
  );
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    body: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.md },
    card: { alignItems: 'center', padding: spacing.xl, borderRadius: radius.lg },
    icon: {
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: theme.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    title: { color: theme.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
    description: {
      color: theme.textMuted,
      fontSize: 13,
      textAlign: 'center',
      marginVertical: spacing.sm,
      marginBottom: spacing.lg,
    },
  });
}
