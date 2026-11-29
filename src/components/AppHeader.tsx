import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { radius, spacing, useAppTheme } from '@/theme';

/** Shared native header used by tabs and detail screens. */
export function AppHeader({
  title,
  subtitle,
  eyebrow,
  showBack = false,
  brand = false,
  actions,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  showBack?: boolean;
  brand?: boolean;
  actions?: ReactNode;
}) {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.row}>
      {showBack ? (
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={23} color={theme.text} />
        </Pressable>
      ) : null}

      {brand ? (
        <View style={styles.brandMark}>
          <Ionicons name="sparkles" size={16} color="#FFFFFF" />
        </View>
      ) : null}

      <View style={styles.copy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.md,
    },
    back: {
      width: 30,
      height: 30,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -4,
    },
    brandMark: {
      width: 32,
      height: 32,
      borderRadius: radius.md,
      backgroundColor: theme.community,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: { flex: 1 },
    eyebrow: {
      color: theme.primary,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1,
    },
    title: {
      color: theme.text,
      fontSize: brandFontSize(),
      fontWeight: '800',
    },
    subtitle: {
      color: theme.textMuted,
      fontSize: 12,
      marginTop: 2,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
  });
}

function brandFontSize(): number {
  return 20;
}
