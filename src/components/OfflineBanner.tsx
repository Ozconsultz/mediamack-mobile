import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useAppTheme } from '@/theme';

export function OfflineBanner() {
  const theme = useAppTheme();
  const [offline, setOffline] = useState(false);

  useEffect(() => NetInfo.addEventListener((state) => setOffline(!state.isConnected)), []);

  if (!offline) return null;
  return (
    <View style={[styles.banner, { backgroundColor: theme.primary }]}>
      <Text style={styles.text}>Offline — showing saved content</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { paddingHorizontal: 16, paddingVertical: 6, alignItems: 'center' },
  text: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
});
