const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
      if (entity.startsWith('#')) {
        const hex = entity[1]?.toLowerCase() === 'x';
        const code = hex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      return NAMED_ENTITIES[entity] ?? match;
    })
    .replace(/&#39;/g, "'");
}

/** Converts rendered WordPress HTML into a plain-text preview. */
export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHref(raw: string): string | undefined {
  const value = raw.trim();
  const candidate = value.startsWith('//') ? `https:${value}` : value;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return /^#[\w-]+$/.test(value) ? value : undefined;
  }
}

/** Converts a limited, common Markdown subset into native-renderable HTML. */
export function inlineMarkdown(text: string, escape = true): string {
  const codeSpans: string[] = [];
  let source = text.replace(/`([^`\n]+)`/g, (_match, code: string) => {
    const index = codeSpans.push(`<code>${escapeHtml(code)}</code>`) - 1;
    return `%%MMCODE${index}%%`;
  });

  if (escape) {
    source = decodeEntities(source)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  source = source
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g, '$1<em>$2</em>')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
      const safe = safeHref(decodeEntities(href));
      return safe ? `<a href="${escapeHtml(safe)}">${label}</a>` : label;
    });

  return source.replace(/%%MMCODE(\d+)%%/g, (_match, index: string) => codeSpans[Number(index)] ?? '');
}

export function isMarkdownContent(input: string): boolean {
  if (!input || !input.trim()) return false;
  return (
    /(^|\n)\s{0,3}(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```)/.test(input) ||
    /\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/.test(input)
  );
}

/** Backwards-compatible alias for callers that think in "looks like Markdown". */
export const looksLikeMarkdown = isMarkdownContent;

export function markdownToHtml(markdown: string): string {
  const fences: string[] = [];
  const source = markdown.replace(
    /```([a-zA-Z0-9_-]*)\r?\n?([\s\S]*?)```/g,
    (_match, _language: string, code: string) => {
      const block = `<pre><code>${escapeHtml(code.replace(/\r?\n$/, ''))}</code></pre>`;
      const index = fences.push(block) - 1;
      return `\n\n%%MMFENCE${index}%%\n\n`;
    },
  );

  const output: string[] = [];
  let paragraph: string[] = [];
  let quote: string[] = [];
  let list: 'ul' | 'ol' | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      output.push(`<p>${inlineMarkdown(paragraph.join('<br/>'))}</p>`);
      paragraph = [];
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      output.push(`<blockquote>${inlineMarkdown(quote.join('<br/>'))}</blockquote>`);
      quote = [];
    }
  };
  const flushList = () => {
    if (list) {
      output.push(`</${list}>`);
      list = null;
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushQuote();
    flushList();
  };

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, '');
    const fence = line.match(/^%%MMFENCE(\d+)%%$/);
    if (fence) {
      flushAll();
      output.push(fences[Number(fence[1])] ?? '');
      continue;
    }
    if (!line.trim()) {
      flushAll();
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (heading) {
      flushAll();
      const level = Math.min(heading[1]?.length ?? 1, 6);
      output.push(`<h${level}>${inlineMarkdown(heading[2] ?? '')}</h${level}>`);
      continue;
    }

    const quoteLine = line.match(/^\s{0,3}>\s?(.*)$/);
    if (quoteLine) {
      flushParagraph();
      flushList();
      quote.push(quoteLine[1] ?? '');
      continue;
    }

    const bullet = line.match(/^\s{0,3}[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      flushQuote();
      if (list !== 'ul') {
        flushList();
        output.push('<ul>');
        list = 'ul';
      }
      output.push(`<li>${inlineMarkdown(bullet[1] ?? '')}</li>`);
      continue;
    }

    const ordered = line.match(/^\s{0,3}\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      flushQuote();
      if (list !== 'ol') {
        flushList();
        output.push('<ol>');
        list = 'ol';
      }
      output.push(`<li>${inlineMarkdown(ordered[1] ?? '')}</li>`);
      continue;
    }

    if (/^\s{0,3}(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      flushAll();
      output.push('<hr/>');
      continue;
    }

    flushQuote();
    flushList();
    paragraph.push(line.trim());
  }
  flushAll();

  return output.join('');
}

function hasBlockHtml(input: string): boolean {
  return /<\s*(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|figure|figcaption|table|thead|tbody|tr|th|td|section|article|iframe|video|audio|br|img|a)\b/i.test(
    input,
  );
}

function protectBlocks(html: string): { html: string; restore: (value: string) => string } {
  const blocks: string[] = [];
  const protectedHtml = html.replace(/<(pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, (match) => {
    const index = blocks.push(match) - 1;
    return `%%MMPROTECT${index}%%`;
  });
  return {
    html: protectedHtml,
    restore: (value: string) =>
      value.replace(/%%MMPROTECT(\d+)%%/g, (_match, index: string) => blocks[Number(index)] ?? ''),
  };
}

function convertInlineMarkdownInHtml(html: string): string {
  const { html: protectedHtml, restore } = protectBlocks(html);
  const converted = protectedHtml
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (!part || part.startsWith('<') || !isMarkdownContent(part)) return part;
      return inlineMarkdown(part, false);
    })
    .join('');
  return restore(converted);
}

function convertBlockMarkdownInHtml(html: string): string {
  const { html: protectedHtml, restore } = protectBlocks(html);
  let output = protectedHtml;

  // WordPress content often keeps literal Markdown inside <p> tags.
  output = output.replace(/<p>\s*(#{1,6})\s+([\s\S]*?)\s*<\/p>/gi, (_match, hashes: string, inner: string) => {
    const level = Math.min(hashes.length, 6);
    return `<h${level}>${convertInlineMarkdownInHtml(inner)}</h${level}>`;
  });
  output = output.replace(/<p>\s*(?:&gt;|>)\s?([\s\S]*?)\s*<\/p>/gi, (_match, inner: string) => {
    return `<blockquote>${convertInlineMarkdownInHtml(inner)}</blockquote>`;
  });
  output = output.replace(/<p>\s*```([\s\S]*?)```\s*<\/p>/gi, (_match, code: string) => {
    return `<pre><code>${escapeHtml(code.replace(/\r?\n$/, ''))}</code></pre>`;
  });
  output = output.replace(/(?:<p>\s*[-*+]\s+([\s\S]*?)\s*<\/p>\s*)+/gi, (block: string) => {
    const items = Array.from(block.matchAll(/<p>\s*[-*+]\s+([\s\S]*?)\s*<\/p>/gi)).map(
      (match) => `<li>${convertInlineMarkdownInHtml(match[1] ?? '')}</li>`,
    );
    return items.length ? `<ul>${items.join('')}</ul>` : block;
  });
  output = output.replace(/(?:<p>\s*\d+[.)]\s+([\s\S]*?)\s*<\/p>\s*)+/gi, (block: string) => {
    const items = Array.from(block.matchAll(/<p>\s*\d+[.)]\s+([\s\S]*?)\s*<\/p>/gi)).map(
      (match) => `<li>${convertInlineMarkdownInHtml(match[1] ?? '')}</li>`,
    );
    return items.length ? `<ol>${items.join('')}</ol>` : block;
  });

  return restore(output);
}

function stripDangerousHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<form\b[^>]*>[\s\S]*?<\/form\s*>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '');
}

function tagAttribute(tag: string, name: string): string | undefined {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = tag.match(pattern);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? undefined;
}

function embedLabel(src: string, title?: string): string {
  const cleanTitle = title?.replace(/\s+/g, ' ').trim();
  if (cleanTitle) return cleanTitle;
  let host = '';
  try {
    host = new URL(src).hostname.toLowerCase();
  } catch {
    // Unparseable sources are still shown with a generic label.
  }
  if (host.includes('youtube') || host === 'youtu.be') return 'YouTube video';
  if (host.includes('vimeo')) return 'Vimeo video';
  if (host.includes('spotify')) return 'Spotify audio';
  if (host.includes('soundcloud')) return 'SoundCloud audio';
  return 'embedded media';
}

function embedAnchor(src: string, title?: string): string {
  const safe = safeHref(decodeEntities(src));
  if (!safe) return '';
  const label = embedLabel(safe, title ? decodeEntities(title) : undefined);
  return `<a href="${escapeHtml(safe)}">Open ${escapeHtml(label)}</a>`;
}

/** Converts embeds into explicit, readable external links instead of dropping them. */
function convertEmbedsToLinks(html: string): string {
  let output = html;
  output = output.replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe\s*>/gi, (_match, attrs: string) =>
    embedAnchor(tagAttribute(attrs, 'src') ?? '', tagAttribute(attrs, 'title')),
  );
  output = output.replace(/<iframe\b([^>]*)\/?>/gi, (_match, attrs: string) =>
    embedAnchor(tagAttribute(attrs, 'src') ?? '', tagAttribute(attrs, 'title')),
  );
  output = output.replace(/<(video|audio)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi, (_match, kind: string, attrs: string, inner: string) => {
    const defaultTitle = kind.toLowerCase() === 'video' ? 'Video' : 'Audio';
    return embedAnchor(
      tagAttribute(attrs, 'src') ?? tagAttribute(inner, 'src') ?? '',
      tagAttribute(attrs, 'title') ?? defaultTitle,
    );
  });
  output = output.replace(/<(video|audio)\b([^>]*)\/?>/gi, (_match, kind: string, attrs: string) =>
    embedAnchor(tagAttribute(attrs, 'src') ?? '', kind.toLowerCase() === 'video' ? 'Video' : 'Audio'),
  );
  output = output.replace(/<embed\b([^>]*)\/?>/gi, (_match, attrs: string) =>
    embedAnchor(tagAttribute(attrs, 'src') ?? '', tagAttribute(attrs, 'title')),
  );
  output = output.replace(/<object\b([^>]*)>([\s\S]*?)<\/object\s*>/gi, (_match, attrs: string) =>
    embedAnchor(tagAttribute(attrs, 'data') ?? '', tagAttribute(attrs, 'title')),
  );
  return output;
}

function sanitizeAttributes(html: string): string {
  return html.replace(/<([a-zA-Z][\w:-]*)([^>]*)>/g, (match, tag: string, attrs: string) => {
    const cleaned = attrs
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s(?:id|class)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\ssrcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\b(href|src|data|poster|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript|vbscript):[^"']*\2/gi, '')
      .replace(/\b(href|action|formaction|xlink:href)\s*=\s*(["'])\s*data:[^"']*\2/gi, '');
    return `<${tag}${cleaned}>`;
  });
}

function normalizeBlockNesting(html: string): string {
  return html
    .replace(/<p>\s*<\/p>/gi, '')
    .replace(/<p>\s*(<(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|table|figure|section|article)\b)/gi, '$1')
    .replace(/(<\/(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|table|figure|section|article)>)\s*<\/p>/gi, '$1')
    .replace(/<br\s*\/?>\s*(?=<(?:p|div|h[1-6]|ul|ol|blockquote|pre|table)\b)/gi, '');
}

/**
 * Prepares untrusted article HTML for react-native-render-html. Markdown is
 * converted only when present; embeds become external links; unsafe markup is
 * removed while safe layout tags are preserved.
 */
export function sanitizeArticleHtml(html: string): string {
  if (typeof html !== 'string' || !html.trim()) return '';

  let output = html;
  if (isMarkdownContent(output) && !hasBlockHtml(output)) {
    output = markdownToHtml(output);
  }

  output = stripDangerousHtml(output);
  output = convertEmbedsToLinks(output);
  output = convertInlineMarkdownInHtml(output);
  output = convertBlockMarkdownInHtml(output);
  output = sanitizeAttributes(output);
  output = normalizeBlockNesting(output);
  return output.trim();
}

/** Word count for rendered HTML or plain text, ignoring markup and symbols. */
export function wordCount(input: string): number {
  if (!input) return 0;
  const text = stripHtml(input)
    .replace(/[#*_`>~]/g, ' ')
    .trim();
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}

/** Estimated reading time in whole minutes, based on word count. */
export function readingTimeWords(input: string, wordsPerMinute = 220): number {
  const words = wordCount(input);
  if (!words) return 0;
  return Math.max(1, Math.ceil(words / Math.max(1, wordsPerMinute)));
}

export function excerptPreview(html: string, length = 180): string {
  const text = stripHtml(html);
  return text.length > length ? `${text.slice(0, length).trimEnd()}…` : text;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
