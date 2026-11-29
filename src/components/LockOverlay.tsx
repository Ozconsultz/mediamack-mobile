import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSettings } from '@/context/SettingsContext';
import { useAppTheme, radius, spacing } from '@/theme';
import { Button } from './ui';

export function LockOverlay() {
  const { locked, unlock } = useSettings();
  const theme = useAppTheme();
  const [error, setError] = useState(false);
  const styles = makeStyles(theme);

  if (!locked) return null;

  const handleUnlock = async () => {
    const ok = await unlock();
    setError(!ok);
  };

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.container}>
        <View style={styles.card}>
          <Ionicons name="lock-closed" size={44} color={theme.primary} />
          <Text style={styles.title}>Mediamack is locked</Text>
          <Text style={styles.message}>
            Use your biometrics or device passcode to continue.
          </Text>
          {error ? <Text style={styles.error}>Authentication was not successful. Try again.</Text> : null}
          <Button title="Unlock" onPress={handleUnlock} />
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
    card: { alignItems: 'center', gap: spacing.md, width: '100%' },
    title: { color: theme.text, fontSize: 22, fontWeight: '800', textAlign: 'center' },
    message: { color: theme.textMuted, fontSize: 14, textAlign: 'center' },
    error: { color: theme.danger, fontSize: 13, textAlign: 'center' },
  });
}
