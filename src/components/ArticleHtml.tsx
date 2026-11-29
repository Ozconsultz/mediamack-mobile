import { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import RenderHtml from 'react-native-render-html';
import { Button } from '@/components/ui';
import { openExternalUrl, safeWebUrl } from '@/lib/browser';
import { sanitizeArticleHtml, stripHtml } from '@/lib/html';
import { radius, spacing, useAppTheme } from '@/theme';

export interface ArticleHtmlProps {
  html: string;
  /** Password/paywalled content: show a locked state instead of a partial body. */
  protected?: boolean;
  /** Website handoff used by the locked and empty states. */
  fallbackUrl?: string;
}

/** Renders sanitized article HTML with native views (no WebView). */
export function ArticleHtml({ html, protected: isProtected = false, fallbackUrl }: ArticleHtmlProps) {
  const { width } = useWindowDimensions();
  const theme = useAppTheme();
  const styles = makeStyles(theme);
  const contentWidth = Math.max(240, width - 64);

  const sanitized = useMemo(() => sanitizeArticleHtml(html), [html]);
  const hasContent = useMemo(() => {
    if (!sanitized.trim()) return false;
    if (stripHtml(sanitized).trim()) return true;
    // Image/tables/embeds have no plain text but are still renderable.
    return /<(?:img|figure|table|ul|ol|blockquote|h[1-6]|pre|a)\b/i.test(sanitized);
  }, [sanitized]);
  const safeFallbackUrl = useMemo(
    () => (fallbackUrl ? safeWebUrl(fallbackUrl) : undefined),
    [fallbackUrl],
  );
  const locked = isProtected || !hasContent;

  const baseStyle = useMemo(
    () => ({
      color: theme.text,
      fontSize: 15,
      lineHeight: 23,
    }),
    [theme.text],
  );
  const tagsStyles = useMemo(
    () => ({
      p: { marginTop: 0, marginBottom: 16 },
      h1: { color: theme.text, fontSize: 23, lineHeight: 29, marginTop: 22, marginBottom: 10 },
      h2: { color: theme.text, fontSize: 20, lineHeight: 26, marginTop: 22, marginBottom: 10 },
      h3: { color: theme.text, fontSize: 17, lineHeight: 23, marginTop: 18, marginBottom: 8 },
      h4: { color: theme.text, fontSize: 15, lineHeight: 21, marginTop: 16, marginBottom: 8 },
      a: { color: theme.community },
      img: { maxWidth: contentWidth },
      figure: { marginTop: 16, marginBottom: 16 },
      figcaption: { color: theme.textMuted, fontSize: 12, textAlign: 'center' as const },
      blockquote: {
        color: theme.text,
        backgroundColor: theme.surfaceAlt,
        borderLeftColor: theme.primary,
        borderLeftWidth: 4,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 16,
        marginBottom: 16,
      },
      ul: { marginTop: 0, marginBottom: 16 },
      ol: { marginTop: 0, marginBottom: 16 },
      li: { marginBottom: 6 },
      pre: {
        backgroundColor: theme.surfaceAlt,
        padding: 12,
        marginTop: 12,
        marginBottom: 16,
      },
      code: { backgroundColor: theme.surfaceAlt, color: theme.text },
      table: { maxWidth: contentWidth, marginTop: 12, marginBottom: 16 },
      th: { borderColor: theme.border, borderWidth: 1, padding: 8 },
      td: { borderColor: theme.border, borderWidth: 1, padding: 8 },
    }),
    [contentWidth, theme],
  );
  const renderersProps = useMemo(
    () => ({
      a: {
        onPress: (_event: unknown, href: string) => {
          void openExternalUrl(href);
        },
      },
    }),
    [],
  );

  if (locked) {
    return (
      <View style={styles.locked}>
        <Ionicons name="lock-closed-outline" size={30} color={theme.primary} />
        <Text style={styles.lockedTitle}>This article is locked</Text>
        <Text style={styles.lockedBody}>
          {isProtected
            ? 'The full article is available on the website.'
            : 'This article has no readable content in the app. You can view it on the website.'}
        </Text>
        <Button
          title="Open on website"
          onPress={() => {
            if (safeFallbackUrl) void openExternalUrl(safeFallbackUrl);
          }}
          disabled={!safeFallbackUrl}
        />
      </View>
    );
  }

  return (
    <RenderHtml
      contentWidth={contentWidth}
      source={{ html: sanitized }}
      baseStyle={baseStyle}
      tagsStyles={tagsStyles}
      renderersProps={renderersProps}
    />
  );
}

function makeStyles(theme: ReturnType<typeof useAppTheme>) {
  return StyleSheet.create({
    locked: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: radius.lg,
    },
    lockedTitle: { color: theme.text, fontSize: 17, fontWeight: '800', textAlign: 'center' },
    lockedBody: { color: theme.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  });
}
