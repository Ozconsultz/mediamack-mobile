import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';

/** Native avatar with an expo-image-backed photo and deterministic initials fallback. */
export function Avatar({
  uri,
  name = '',
  size = 36,
  style,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  style?: object;
}) {
  const theme = useAppTheme();
  const initials = getInitials(name);
  const dimension = { width: size, height: size, borderRadius: size / 2 };

  return (
    <View style={[styles.avatar, dimension, { backgroundColor: theme.surfaceAlt }, style]}>
      {uri ? (
        <Image
          source={uri}
          style={[styles.image, dimension]}
          contentFit="cover"
          transition={160}
        />
      ) : (
        <Text
          style={[
            styles.text,
            { color: theme.primary, fontSize: Math.max(10, Math.round(size * 0.36)) },
          ]}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}

function getInitials(value: unknown): string {
  const name = typeof value === 'string' ? value : value == null ? '' : String(value);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '';
  return `${first}${last}`.toUpperCase();
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  text: {
    fontWeight: '800',
  },
});
