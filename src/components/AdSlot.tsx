import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, useAppTheme } from '@/theme';

/**
 * Native ad placeholder.
 *
 * Nothing here uses WebView or AdSense scripts. Swap the inner View for a
 * `react-native-google-mobile-ads` BannerAd / NativeAd when ad unit IDs are
 * available; keep the surrounding spacing and label for consistent layout.
 */
export function AdSlot({
  label = 'Sponsored',
  height = 76,
  style,
}: {
  label?: string;
  height?: number;
  style?: object;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <View style={[styles.slot, { height }, style]} accessibilityLabel={`${label} ad space`}>
      <Ionicons name="pricetag-outline" size={15} color={theme.textMuted} />
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.hint}>Native ad space</Text>
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    slot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.border,
      borderRadius: radius.md,
      backgroundColor: theme.surface,
      marginVertical: spacing.md,
    },
    copy: {
      alignItems: 'flex-start',
    },
    label: {
      color: theme.textMuted,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    hint: {
      color: theme.textMuted,
      fontSize: 12,
      marginTop: 2,
    },
  });
}
