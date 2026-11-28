import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import RenderHtml from 'react-native-render-html';
import { openExternalUrl } from '@/lib/browser';
import { sanitizeArticleHtml } from '@/lib/html';
import { useAppTheme } from '@/theme';

/** Renders sanitized WordPress article HTML with native views (no WebView). */
export function ArticleHtml({ html }: { html: string }) {
  const { width } = useWindowDimensions();
  const theme = useAppTheme();
  const contentWidth = Math.max(240, width - 64);

  const source = useMemo(() => ({ html: sanitizeArticleHtml(html) }), [html]);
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

  return (
    <RenderHtml
      contentWidth={contentWidth}
      source={source}
      baseStyle={baseStyle}
      tagsStyles={tagsStyles}
      renderersProps={renderersProps}
    />
  );
}
