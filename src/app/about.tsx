import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/AppHeader';
import { Card } from '@/components/ui';
import { APP_NAME, APP_VERSION, GITHUB_REPO, SITE_URL } from '@/config';
import { openExternalUrl } from '@/lib/browser';
import { spacing, useAppTheme } from '@/theme';

const RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

export default function AboutScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader title="About Mediamack" subtitle="App details, updates and support" showBack />

        <View style={styles.intro}>
          <View style={styles.mark}>
            <Ionicons name="sparkles" size={28} color="#FFFFFF" />
          </View>
          <Text style={styles.name}>{APP_NAME}</Text>
          <Text style={styles.description}>
            Community-powered reviews, discussions and messages from Mediamack and Gistwheel.
          </Text>
        </View>

        <Card>
          <InfoRow icon="information-circle-outline" label="App version" value={`v${APP_VERSION}`} />
          <InfoRow icon="business-outline" label="Publisher" value="Gistwheel" />
        </Card>

        <Text style={styles.section}>Explore and get help</Text>
        <Card>
          <ActionRow
            icon="globe-outline"
            label="Official website"
            description="Browse Mediamack reviews"
            onPress={() => void openExternalUrl(SITE_URL)}
          />
          <ActionRow
            icon="newspaper-outline"
            label="App updates"
            description="See the latest version and release notes"
            onPress={() => void openExternalUrl(RELEASES_URL)}
          />
          <ActionRow
            icon="shield-checkmark-outline"
            label="Report an issue"
            description="Send a report to the support team"
            onPress={() => router.push('/report-error')}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={20} color={theme.textMuted} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function ActionRow({
  icon,
  label,
  description,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  description: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const styles = makeStyles(theme);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${description}`}
      onPress={onPress}
      style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={theme.textMuted} />
      <View style={styles.actionCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.descriptionSmall}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.background },
    content: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
    intro: { alignItems: 'center', paddingVertical: spacing.xl, paddingHorizontal: spacing.md },
    mark: {
      width: 64,
      height: 64,
      borderRadius: 20,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    name: { color: theme.text, fontSize: 24, fontWeight: '800' },
    description: { color: theme.textMuted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: spacing.sm },
    section: { color: theme.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: spacing.sm, marginBottom: spacing.sm },
    infoRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.md, borderBottomWidth: 1, borderBottomColor: theme.border },
    rowLabel: { color: theme.text, fontSize: 15, fontWeight: '600' },
    value: { color: theme.textMuted, fontSize: 14, marginLeft: 'auto' },
    actionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 62, gap: spacing.md, borderBottomWidth: 1, borderBottomColor: theme.border },
    actionCopy: { flex: 1 },
    descriptionSmall: { color: theme.textMuted, fontSize: 12, marginTop: 3 },
    pressed: { opacity: 0.7 },
  });
}
