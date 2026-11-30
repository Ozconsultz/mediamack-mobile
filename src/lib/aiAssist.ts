import { asArray, asText } from './guards';

/**
 * Optional, no-key writing assist for public content only.
 *
 * Uses Pollinations' free anonymous text endpoint. It is deliberately never
 * used for private messages. Prompts may be cached by the provider, so users
 * must enable this explicitly in Settings and should avoid personal details.
 */
const AI_ASSIST_ENDPOINT = 'https://text.pollinations.ai/openai';
const AI_ASSIST_MODEL = 'openai-fast';
const MIN_REQUEST_INTERVAL_MS = 45_000;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_CONTEXT_CHARS = 600;
const MAX_DRAFT_CHARS = 2_000;

export const AI_ASSIST_DISCLOSURE =
  'Optional free writing assist. It needs no API key, but prompts are sent to a public service and may be cached. Never include private details; messages are never assisted.';

export type AiAssistKind =
  | 'topic-title'
  | 'topic-body'
  | 'topic-tags'
  | 'reply'
  | 'review-title'
  | 'review-body'
  | 'review-pros'
  | 'review-cons'
  | 'request-title'
  | 'request-field'
  | 'request-note';

const TASK_PROMPTS: Record<AiAssistKind, string> = {
  'topic-title': 'Write one concise community topic title, at most 12 words. No quotes.',
  'topic-body':
    'Write a thoughtful community topic of 120-180 words with a clear opening, a little context and one open question. Plain text only.',
  'topic-tags': 'Suggest 3-5 short lowercase topic tags separated by commas. No explanation.',
  reply: 'Write a concise, civil reply of 40-90 words that adds something useful. Plain text only.',
  'review-title': 'Write one honest, specific review headline, at most 12 words. No quotes.',
  'review-body':
    'Write a balanced review of 120-180 words covering what worked, what did not and who it suits. Plain text only.',
  'review-pros': 'Write 3-5 concise pros, one per line, without bullets or numbering.',
  'review-cons': 'Write 3-5 concise cons, one per line, without bullets or numbering.',
  'request-title': 'Write a short, clear item name for a review request, at most 10 words. No quotes.',
  'request-field':
    'Write a short, factual answer for the requested field. Keep it under 120 words and do not invent URLs.',
  'request-note': 'Write a polite 40-80 word note explaining why this item should be reviewed.',
};

class AssistError extends Error {}

let lastRequestAt = 0;

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
}

function formatSeconds(ms: number): string {
  return `${Math.max(1, Math.ceil(ms / 1000))}s`;
}

function cleanDraft(value: string): string {
  let text = value.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[a-z]*\s*/i, '').replace(/```$/, '').trim();
  }
  const quoted = text.match(/^["'“”]([\s\S]*)["'“”]$/);
  if (quoted?.[1]) text = quoted[1].trim();
  return text;
}

function buildPrompt(kind: AiAssistKind, context: string, current: string): string {
  const parts = [
    `Task: ${TASK_PROMPTS[kind]}`,
    context.trim() ? `Context: ${truncate(context.trim(), MAX_CONTEXT_CHARS)}` : '',
    current.trim()
      ? `Existing draft, use only as direction: ${truncate(current.trim(), MAX_DRAFT_CHARS)}`
      : '',
    'Return only the draft text. No headings, no markdown, no quotation marks, no explanation.',
  ];
  return parts.filter(Boolean).join('\n\n');
}

function extractContent(raw: string): string {
  try {
    const payload = JSON.parse(raw) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      output_text?: unknown;
      text?: unknown;
    };
    const choiceContent = asArray<{ message?: { content?: unknown } }>(payload.choices)[0]?.message
      ?.content;
    return cleanDraft(asText(choiceContent) || asText(payload?.output_text) || asText(payload?.text));
  } catch {
    return cleanDraft(raw);
  }
}

/** Generates one opt-in draft. Throws a user-facing error on limits or failure. */
export async function generateAssistText({
  kind,
  context = '',
  current = '',
}: {
  kind: AiAssistKind;
  context?: string;
  current?: string;
}): Promise<string> {
  const elapsed = Date.now() - lastRequestAt;
  if (lastRequestAt && elapsed < MIN_REQUEST_INTERVAL_MS) {
    throw new AssistError(
      `The free AI service allows one draft every 45 seconds. Try again in ${formatSeconds(MIN_REQUEST_INTERVAL_MS - elapsed)}.`,
    );
  }
  lastRequestAt = Date.now();

  const controller = new AbortController();
  const timeout: ReturnType<typeof setTimeout> = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const response = await fetch(AI_ASSIST_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: AI_ASSIST_MODEL,
        messages: [
          {
            role: 'system',
            content:
              'You help people write original drafts for a public community website. Do not claim personal experience, invent facts or URLs, or include private information.',
          },
          { role: 'user', content: buildPrompt(kind, context, current) },
        ],
      }),
      signal: controller.signal,
    });

    const raw = await response.text();
    const retryAfter = Number(response.headers.get('Retry-After'));
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 0;

    if (response.status === 402 || response.status === 429) {
      throw new AssistError(
        delay
          ? `The free AI limit was reached. Try again in ${formatSeconds(delay)}.`
          : 'The free AI limit was reached. Please try again later.',
      );
    }
    if (!response.ok) {
      throw new AssistError(`The free AI service returned an error (${response.status}).`);
    }

    const content = extractContent(raw);
    if (!content) throw new AssistError('The AI service returned an empty draft. Please try again.');
    return content;
  } catch (error) {
    if (error instanceof AssistError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AssistError('The AI service took too long. Please try again.');
    }
    throw new AssistError('Could not reach the free AI service. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
  }
}
