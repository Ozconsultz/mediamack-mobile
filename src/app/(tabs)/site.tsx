import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import { SITE_URL } from '@/config';
import { spacing, useAppTheme } from '@/theme';

export default function SiteScreen() {
  const theme = useAppTheme();
  const [key, setKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const styles = makeStyles(theme);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Full website</Text>
          <Text style={styles.subtitle}>Every page, exactly as on the web</Text>
        </View>
        <Pressable onPress={() => { setLoading(true); setKey((value) => value + 1); }} hitSlop={8}>
          <Ionicons name="refresh" size={22} color={theme.text} />
        </Pressable>
      </View>
      <View style={styles.webContainer}>
        <WebView
          key={key}
          source={{ uri: SITE_URL }}
          style={styles.web}
          javaScriptEnabled
          domStorageEnabled
          allowsFullscreenVideo
          startInLoadingState
          renderLoading={() => (
            <View style={styles.loading}>
              <ActivityIndicator color={theme.primary} />
            </View>
          )}
          onLoadEnd={() => setLoading(false)}
        />
        {loading ? <View style={styles.loadingBar} /> : null}
      </View>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.md },
    title: { color: theme.text, fontSize: 20, fontWeight: '800' },
    subtitle: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
    webContainer: { flex: 1, marginHorizontal: spacing.sm, marginBottom: spacing.sm, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.surface },
    web: { flex: 1, backgroundColor: theme.surface },
    loading: { position: 'absolute', left: 0, right: 0, top: 80, alignItems: 'center' },
    loadingBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 2, backgroundColor: theme.primary },
  });
}
