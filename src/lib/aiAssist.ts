import {
  AI_PROVIDERS,
  aiProviderRequiresKey,
  getAiKey,
  isAiProviderId,
  type AiProviderId,
} from './aiKeys';
import { asArray, asText } from './guards';

/**
 * Optional writing assist for public content only.
 *
 * The selected provider receives the prompt text. BYOK keys stay in
 * SecureStore and are sent directly to that provider. This module is never
 * used by private Messages screens.
 */
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_CONTEXT_CHARS = 600;
const MAX_DRAFT_CHARS = 2_000;

const COOLDOWN_MS: Record<AiProviderId, number> = {
  pollinations: 45_000,
  openrouter: 2_000,
  gemini: 2_000,
  huggingface: 2_000,
};

const lastRequestAt: Partial<Record<AiProviderId, number>> = {};

export const AI_ASSIST_DISCLOSURE =
  'Optional writing assist for public drafts. Choose a provider in Settings → AI providers. Prompts are sent to that provider and may be processed or cached outside Mediamack. Never include private details; messages are never assisted.';

export const AI_PROVIDER_DISCLOSURE =
  'Your key is stored on this device and sent only to the provider you choose. Mediamack does not see or store it. You are responsible for that provider’s limits and costs. AI output is a draft only — review it before posting.';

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

const SYSTEM_PROMPT =
  'You help people write original drafts for a public community website. Do not claim personal experience, invent facts or URLs, or include private information.';

class AssistError extends Error {}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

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
  return truncate(text, MAX_DRAFT_CHARS);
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

interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

function openAiRequest(
  url: string,
  model: string,
  system: string,
  prompt: string,
  key?: string,
  extraHeaders: Record<string, string> = {},
): ProviderRequest {
  return {
    url,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  };
}

function buildRequest(provider: AiProviderId, key: string | undefined, prompt: string): ProviderRequest {
  switch (provider) {
    case 'pollinations':
      return openAiRequest(
        'https://text.pollinations.ai/openai',
        AI_PROVIDERS.pollinations.model,
        SYSTEM_PROMPT,
        prompt,
      );
    case 'openrouter':
      return openAiRequest(
        'https://openrouter.ai/api/v1/chat/completions',
        AI_PROVIDERS.openrouter.model,
        SYSTEM_PROMPT,
        prompt,
        key,
        { 'HTTP-Referer': 'https://mediamack.gistwheel.com', 'X-Title': 'Mediamack' },
      );
    case 'gemini':
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${AI_PROVIDERS.gemini.model}:generateContent`,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-goog-api-key': key ?? '',
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1024 },
        }),
      };
    case 'huggingface':
      return openAiRequest(
        'https://router.huggingface.co/v1/chat/completions',
        AI_PROVIDERS.huggingface.model,
        SYSTEM_PROMPT,
        prompt,
        key,
      );
  }
}

function responseText(payload: unknown, provider: AiProviderId): string {
  const record = recordOf(payload);
  if (!record) return '';

  if (provider === 'gemini') {
    const candidates = asArray<{
      content?: { parts?: Array<{ text?: unknown }> };
    }>(record.candidates);
    const parts = asArray<{ text?: unknown }>(candidates[0]?.content?.parts);
    return parts.map((part) => asText(part?.text)).join('').trim();
  }

  const choices = asArray<{ message?: { content?: unknown } }>(record.choices);
  return (
    asText(choices[0]?.message?.content) ||
    asText(record.output_text) ||
    asText(record.text) ||
    ''
  ).trim();
}

function extractContent(raw: string, provider: AiProviderId): string {
  try {
    return responseText(JSON.parse(raw), provider);
  } catch {
    return raw;
  }
}

function friendlyHttpError(provider: AiProviderId, status: number, retryAfter: number): AssistError {
  const label = AI_PROVIDERS[provider].shortLabel;
  if (status === 401 || status === 403) {
    return new AssistError(
      `${label} rejected the key. Open Settings → AI providers, check the key and try again.`,
    );
  }
  if (status === 402 || status === 429) {
    return retryAfter > 0
      ? new AssistError(`${label} limit reached. Try again in ${formatSeconds(retryAfter)}.`)
      : new AssistError(`${label} limit reached. Please try again later.`);
  }
  if (status === 404) {
    return new AssistError(`${label} is temporarily unavailable. Try another provider.`);
  }
  return new AssistError(`${label} returned an error (${status}). Please try again.`);
}

async function performRequest({
  provider,
  prompt,
  skipCooldown = false,
}: {
  provider: AiProviderId;
  prompt: string;
  skipCooldown?: boolean;
}): Promise<string> {
  if (!isAiProviderId(provider)) {
    throw new AssistError('Choose a valid AI provider in Settings.');
  }

  const now = Date.now();
  const elapsed = now - (lastRequestAt[provider] ?? 0);
  const cooldown = COOLDOWN_MS[provider];
  if (!skipCooldown && lastRequestAt[provider] && elapsed < cooldown) {
    throw new AssistError(
      `${AI_PROVIDERS[provider].shortLabel} allows one draft every ${formatSeconds(
        cooldown,
      )}. Try again in ${formatSeconds(cooldown - elapsed)}.`,
    );
  }
  lastRequestAt[provider] = now;

  const key = aiProviderRequiresKey(provider) ? await getAiKey(provider) : undefined;
  if (aiProviderRequiresKey(provider) && !key) {
    throw new AssistError(
      `Add your ${AI_PROVIDERS[provider].shortLabel} key in Settings → AI providers first.`,
    );
  }

  const request = buildRequest(provider, key, prompt);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
    });
    const raw = await response.text();
    const retryAfterSeconds = Number(response.headers.get('Retry-After'));
    const retryAfter =
      Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 0;

    if (!response.ok) throw friendlyHttpError(provider, response.status, retryAfter);

    const content = cleanDraft(extractContent(raw, provider));
    if (!content) throw new AssistError('The AI provider returned an empty draft. Please try again.');
    return content;
  } catch (error) {
    if (error instanceof AssistError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AssistError('The AI provider took too long. Please try again.');
    }
    throw new AssistError(
      `Could not reach ${AI_PROVIDERS[provider].shortLabel}. Check your connection and try again.`,
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Generates one opt-in draft. Throws a user-facing error on limits or failure. */
export async function generateAssistText({
  kind,
  context = '',
  current = '',
  provider = 'pollinations',
}: {
  kind: AiAssistKind;
  context?: string;
  current?: string;
  provider?: AiProviderId;
}): Promise<string> {
  return performRequest({ provider, prompt: buildPrompt(kind, context, current) });
}

/** Small provider check used by the BYOK settings screen. */
export async function testAiProvider(provider: AiProviderId): Promise<string> {
  const result = await performRequest({
    provider,
    prompt: 'Reply with exactly: Connection OK',
    skipCooldown: true,
  });
  return truncate(result || 'Connection OK', 120);
}
