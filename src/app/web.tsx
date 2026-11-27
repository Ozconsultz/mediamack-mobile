import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { openBrowserAsync } from 'expo-web-browser';
import { SITE_URL } from '@/config';
import { spacing, useAppTheme } from '@/theme';

export default function WebScreen() {
  const params = useLocalSearchParams<{ url: string }>();
  const router = useRouter();
  const theme = useAppTheme();
  const raw = String(params.url ?? SITE_URL);
  const url = safeDecode(raw);
  const [key, setKey] = useState(0);
  const styles = makeStyles(theme);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>Website</Text>
        <View style={styles.actions}>
          <Pressable onPress={() => setKey((value) => value + 1)} hitSlop={8}>
            <Ionicons name="refresh" size={21} color={theme.text} />
          </Pressable>
          <Pressable onPress={() => void openBrowserAsync(url)} hitSlop={8}>
            <Ionicons name="open-outline" size={21} color={theme.text} />
          </Pressable>
        </View>
      </View>
      <WebView
        key={key}
        source={{ uri: url }}
        style={styles.web}
        javaScriptEnabled
        domStorageEnabled
        allowsFullscreenVideo
        startInLoadingState
      />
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
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
    title: { color: theme.text, fontSize: 17, fontWeight: '700', flex: 1 },
    actions: { flexDirection: 'row', gap: spacing.lg },
    web: { flex: 1, backgroundColor: theme.surface },
  });
}
