import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme, radius, spacing } from '@/theme';

export function Card({
  children,
  onPress,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: object;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const content = <View style={[styles.card, style]}>{children}</View>;
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}>
      {content}
    </Pressable>
  ) : (
    content
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const background =
    variant === 'primary'
      ? theme.primary
      : variant === 'danger'
        ? theme.danger
        : variant === 'secondary'
          ? theme.surfaceAlt
          : 'transparent';
  const textColor =
    variant === 'primary' || variant === 'danger' ? '#FFFFFF' : theme.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, opacity: disabled || loading ? 0.55 : pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderColor: theme.border, borderWidth: 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  active = false,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? theme.primary : theme.surface,
          borderColor: active ? theme.primary : theme.border,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Rating({ value, max = 5, size = 16 }: { value: number; max?: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {Array.from({ length: max }, (_, index) => (
        <Ionicons
          key={index}
          name={index < Math.round(value) ? 'star' : 'star-outline'}
          size={size}
          color="#F5A623"
        />
      ))}
    </View>
  );
}

export function ScreenTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.titleBlock}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function EmptyState({ title, message }: { title: string; message?: string }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.state}>
      <Ionicons name="information-circle-outline" size={38} color={theme.textMuted} />
      <Text style={[styles.stateTitle, { color: theme.text }]}>{title}</Text>
      {message ? <Text style={styles.stateText}>{message}</Text> : null}
    </View>
  );
}

export function LoadingState({ label = 'Loadingâ€¦' }: { label?: string }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.state}>
      <ActivityIndicator color={theme.primary} />
      <Text style={styles.stateText}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.state}>
      <Ionicons name="alert-circle-outline" size={38} color={theme.danger} />
      <Text style={[styles.stateTitle, { color: theme.text }]}>Something went wrong</Text>
      <Text style={styles.stateText}>{message}</Text>
      {onRetry ? <Button title="Try again" onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.border,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    button: {
      minHeight: 46,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
    },
    buttonText: { fontWeight: '700', fontSize: 15 },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      marginRight: spacing.sm,
      marginBottom: spacing.sm,
    },
    chipText: { fontSize: 13, fontWeight: '600' },
    titleBlock: { marginBottom: spacing.lg },
    title: { fontSize: 26, fontWeight: '800', color: theme.text },
    subtitle: { fontSize: 14, color: theme.textMuted, marginTop: spacing.xs },
    state: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, gap: spacing.sm },
    stateTitle: { fontSize: 16, fontWeight: '700', marginTop: spacing.sm },
    stateText: { fontSize: 14, color: theme.textMuted, textAlign: 'center', maxWidth: 300 },
  });
}
