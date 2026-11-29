/** Typed access to the private Gistwheel bridge REST API. */

import { upgradeBridgeSession } from './auth';
import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { decodeEntities, sanitizeArticleHtml, stripHtml } from './html';
import { requestData } from './http';
import { getBridgeToken } from './token';

const NS = '/gistwheel-bridge/v1';

export interface BridgeMember {
  id?: number | string;
  displayName?: string;
  name?: string;
  avatarUrl?: string;
  [key: string]: unknown;
}

export interface BridgeThread {
  id: number;
  title?: string;
  preview?: string;
  lastActivity?: string;
  unreadCount?: number;
  participants?: BridgeMember[];
  [key: string]: unknown;
}

export interface BridgeMessage {
  id: string | number;
  message?: string;
  text?: string;
  message_text?: string;
  body_text?: string;
  content?: string;
  contentHtml?: string;
  createdAt?: string;
  author?: BridgeMember;
  sender?: BridgeMember;
  viewerState?: { isMine?: boolean; [key: string]: unknown };
  [key: string]: unknown;
}

interface Collection<T> {
  items?: T[];
  messages?: T[];
  nextCursor?: string;
  hasMore?: boolean;
  page?: number;
  total?: number;
  totalPages?: number;
  source?: string;
  threadId?: number;
}

export interface BridgeThreadPage {
  threads: BridgeThread[];
  nextCursor?: string;
  hasMore: boolean;
  page?: number;
  total?: number;
}

export interface BridgeMessagePage {
  messages: BridgeMessage[];
  nextCursor?: string;
  hasMore: boolean;
}

/**
 * MVS/Jetonomy message payloads use many different field names, and the bridge
 * normalizer may omit some entirely. Every lookup below is deliberately loose
 * and defensive; nothing here changes bridge authentication or token mode.
 */
const TEXT_CANDIDATES: ReadonlyArray<{ path: string; html?: boolean }> = [
  { path: 'message' },
  { path: 'text' },
  { path: 'message_text' },
  { path: 'body_text' },
  { path: 'body' },
  { path: 'description' },
  { path: 'excerpt' },
  { path: 'content' },
  { path: 'content_html', html: true },
  { path: 'contentHtml', html: true },
  { path: 'message.message' },
  { path: 'message.text' },
  { path: 'message.message_text' },
  { path: 'message.body_text' },
  { path: 'message.body' },
  { path: 'message.description' },
  { path: 'message.excerpt' },
  { path: 'message.content' },
  { path: 'message.content_html', html: true },
  { path: 'message.contentHtml', html: true },
  { path: 'data.message' },
  { path: 'data.text' },
  { path: 'data.content' },
  { path: 'data.body' },
  { path: 'data.content_html', html: true },
];

const ID_PATHS = [
  'id',
  'message_id',
  'conversation_message_id',
  'message.id',
  'message.message_id',
  'message.conversation_message_id',
  'data.id',
  'data.message_id',
];

const SENDER_ID_PATHS = [
  'user_id',
  'sender_id',
  'from_id',
  'author_id',
  'member_id',
  'userId',
  'senderId',
  'fromUserId',
  'authorId',
  'author.id',
  'sender.id',
  'user.id',
  'member.id',
  'message.user_id',
  'message.sender_id',
  'message.from_id',
  'message.author_id',
  'message.author.id',
  'message.sender.id',
  'message.user.id',
  'data.user_id',
  'data.sender_id',
  'data.author.id',
];

const AUTHOR_PATHS = [
  'author',
  'sender',
  'user',
  'member',
  'from',
  'message.author',
  'message.sender',
  'message.user',
  'data.author',
  'data.sender',
];

const IS_MINE_PATHS = [
  'viewerState.isMine',
  'viewer_state.isMine',
  'viewer_state.is_mine',
  'viewer_state.mine',
  'viewer.isMine',
  'viewer.is_mine',
  'isMine',
  'is_mine',
  'mine',
  'own',
  'isOwn',
  'is_own',
  'message.isMine',
  'message.is_mine',
  'message.mine',
  'data.isMine',
  'data.is_mine',
];

const CREATED_AT_PATHS = [
  'createdAt',
  'created_at',
  'date',
  'timestamp',
  'time',
  'message.createdAt',
  'message.created_at',
  'data.created_at',
];

/**
 * Ensures a Gistwheel bridge token is available before bridge requests.
 * Plugin sessions can acquire one on demand; other sessions already have one.
 */
export async function ensureBridgeToken(): Promise<boolean> {
  if (await getBridgeToken()) return true;
  await upgradeBridgeSession();
  return Boolean(await getBridgeToken());
}

const BRIDGE_ERROR_CODES = [
  'gmb_unauthorized',
  'mm_unauthorized',
  'gmb_bridge_token_expired',
] as const;

function bridgeErrorCode(error: unknown): string | undefined {
  if (typeof error === 'string') return matchBridgeErrorCode(error);
  if (!error || typeof error !== 'object') return undefined;

  const record = error as Record<string, unknown>;
  const payload = record.payload as Record<string, unknown> | undefined;
  const candidates = [record.code, payload?.code, record.message];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const code = matchBridgeErrorCode(candidate);
    if (code) return code;
  }
  return undefined;
}

function matchBridgeErrorCode(value: string): string | undefined {
  return BRIDGE_ERROR_CODES.find((code) => value.toLowerCase().includes(code));
}

/** Converts bridge failures into short, user-facing messages (never raw tokens/codes). */
export function friendlyBridgeError(
  error: unknown,
  fallback = 'Messages are temporarily unavailable. Reconnect Gistwheel and try again.',
): string {
  switch (bridgeErrorCode(error)) {
    case 'gmb_unauthorized':
      return 'Your Gistwheel connection is no longer authorized. Reconnect Gistwheel to continue.';
    case 'mm_unauthorized':
      return 'Your Mediamack session is no longer authorized. Sign in again, then reconnect Gistwheel.';
    case 'gmb_bridge_token_expired':
      return 'Your Gistwheel connection has expired. Reconnect Gistwheel to continue.';
    default:
      return fallback;
  }
}

export async function getBridgeThreads({
  page = 1,
  perPage = 30,
  signal,
}: {
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
} = {}): Promise<BridgeThreadPage> {
  const payload = await requestData<Collection<BridgeThread>>({
    path: `${NS}/messages/threads`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { tab: 'all', per_page: perPage, page },
    auth: true,
    signal,
  });
  return {
    threads: payload.items ?? [],
    nextCursor: payload.nextCursor,
    hasMore: Boolean(payload.hasMore),
    page: payload.page,
    total: payload.total,
  };
}

export async function getBridgeThread(
  id: number,
  {
    before,
    perPage = 30,
    signal,
  }: { before?: string | number; perPage?: number; signal?: AbortSignal } = {},
): Promise<BridgeMessagePage> {
  const payload = await requestData<Collection<BridgeMessage>>({
    path: `${NS}/messages/threads/${id}`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { before, per_page: perPage },
    auth: true,
    signal,
  });
  return {
    messages: normalizeBridgeMessages(payload as unknown),
    nextCursor: payload.nextCursor,
    hasMore: Boolean(payload.hasMore),
  };
}

export async function sendBridgeMessage(input: {
  conversationId?: number;
  recipientId?: number;
  content: string;
}): Promise<void> {
  await requestData({
    path: `${NS}/messages/send`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    method: 'POST',
    auth: true,
    body: {
      conversation_id: input.conversationId,
      recipient_id: input.recipientId,
      content: input.content,
    },
  });
}

/** Plain text for a bubble. Never emits markup when a text field exists. */
export function messageText(message: BridgeMessage | unknown): string {
  const record = recordOf(message);
  if (!record) return '';
  return textContent(record)?.plain ?? '';
}

/**
 * Best-effort ownership check. Explicit upstream flags win; otherwise the
 * sender ID is compared with the current user when both are available.
 */
export function isMineMessage(
  message: BridgeMessage | unknown,
  currentUserId?: number | string | null,
): boolean {
  const record = recordOf(message);
  if (!record) return false;

  const flag = boolValue(firstDefined(record, IS_MINE_PATHS));
  if (flag !== undefined) return flag;

  if (currentUserId === undefined || currentUserId === null || currentUserId === '') return false;
  const senderId = idValue(firstDefined(record, SENDER_ID_PATHS));
  return senderId !== undefined && String(senderId) === String(currentUserId);
}

/**
 * Normalizes an MVS/Jetonomy message into the app's bridge contract. Returns
 * `null` for null/malformed entries so a single bad upstream row cannot break
 * the thread.
 */
export function normalizeBridgeMessage(
  raw: unknown,
  currentUserId?: number | string | null,
  fallbackId?: string | number,
): BridgeMessage | null {
  const record = recordOf(raw);
  if (!record) return null;

  const text = textContent(record);
  const recordId = idValue(firstDefined(record, ID_PATHS));
  const explicitId = recordId ?? idValue(fallbackId);
  // A row with neither a usable ID nor any text is a malformed collection
  // wrapper, not a message. Keep ID-only rows (e.g. media-only messages).
  if (!text && recordId === undefined) return null;
  const id = explicitId ?? fallbackKey(text?.plain);

  const authorRecord = recordOf(firstDefined(record, AUTHOR_PATHS));
  const senderId = idValue(firstDefined(record, SENDER_ID_PATHS));
  const author: BridgeMember = { ...(authorRecord ?? {}) };
  const displayName = stringValue(
    authorRecord ? firstDefined(authorRecord, ['displayName', 'display_name', 'name', 'username']) : undefined,
  );
  const avatarUrl = stringValue(
    authorRecord ? firstDefined(authorRecord, ['avatarUrl', 'avatar_url', 'avatar']) : undefined,
  );
  if (displayName) {
    author.displayName = displayName;
    if (!author.name) author.name = displayName;
  }
  if (avatarUrl) author.avatarUrl = avatarUrl;
  if (senderId !== undefined && author.id === undefined) author.id = senderId;

  const viewerRecord =
    recordOf(
      firstDefined(record, [
        'viewerState',
        'viewer_state',
        'viewer',
        'message.viewerState',
        'message.viewer_state',
      ]),
    ) ?? {};
  const viewerState: { isMine?: boolean; [key: string]: unknown } = { ...viewerRecord };
  const mineFlag = boolValue(firstDefined(record, IS_MINE_PATHS));
  if (mineFlag !== undefined) {
    viewerState.isMine = mineFlag;
  } else if (
    senderId !== undefined &&
    currentUserId !== undefined &&
    currentUserId !== null &&
    currentUserId !== '' &&
    String(senderId) === String(currentUserId)
  ) {
    viewerState.isMine = true;
  }

  const createdAt = stringValue(firstDefined(record, CREATED_AT_PATHS));
  const normalized: BridgeMessage = {
    ...record,
    id,
    content: text?.plain ?? '',
    contentHtml: text?.html ?? '',
    author,
    viewerState,
  };
  if (createdAt) normalized.createdAt = createdAt;
  return normalized;
}

/** Normalizes any supported collection wrapper, skipping malformed entries. */
export function normalizeBridgeMessages(
  raw: unknown,
  currentUserId?: number | string | null,
): BridgeMessage[] {
  return messageCollection(raw)
    .map((entry, index) => normalizeBridgeMessage(entry, currentUserId, `local-${index}`))
    .filter((message): message is BridgeMessage => Boolean(message));
}

function messageCollection(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = recordOf(value);
  if (!record) return [];
  for (const key of ['items', 'messages', 'results', 'data']) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  const data = recordOf(record.data);
  for (const key of ['items', 'messages']) {
    if (Array.isArray(data?.[key])) return data?.[key] as unknown[];
  }
  return [];
}

interface TextContent {
  plain: string;
  html: string;
}

function textContent(record: Record<string, unknown>): TextContent | null {
  let plain = '';
  let html = '';

  for (const candidate of TEXT_CANDIDATES) {
    const raw = stringValue(getPath(record, candidate.path));
    if (!raw || !raw.trim()) continue;
    const isHtml = Boolean(candidate.html) || looksLikeHtml(raw);
    const asPlain = isHtml ? stripHtml(raw) : decodeEntities(raw).trim();
    if (!plain && asPlain) {
      plain = asPlain;
      html = isHtml ? sanitizeArticleHtml(raw) : `<p>${escapeHtml(raw)}</p>`;
    }
  }

  // Prefer an explicit HTML field for contentHtml when one is present.
  for (const candidate of TEXT_CANDIDATES) {
    if (!candidate.html) continue;
    const raw = stringValue(getPath(record, candidate.path));
    if (raw && raw.trim()) {
      html = sanitizeArticleHtml(raw);
      break;
    }
  }

  return plain ? { plain, html } : null;
}

function getPath(record: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    const nested = recordOf(current);
    return nested ? nested[key] : undefined;
  }, record);
}

function firstDefined(record: Record<string, unknown>, paths: string[]): unknown {
  for (const path of paths) {
    const value = getPath(record, path);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const record = recordOf(value);
  if (!record) return undefined;
  for (const key of ['rendered', 'text', 'value', 'html', 'content']) {
    if (typeof record[key] === 'string') return record[key] as string;
  }
  return undefined;
}

function idValue(value: unknown): string | number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
  }
  return undefined;
}

function boolValue(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'y', 'mine', 'own'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'n'].includes(normalized)) return false;
  }
  return undefined;
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-zA-Z][\w-]*(\s[^>]*)?>/.test(value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fallbackKey(text?: string): string {
  if (!text) return `local-${Date.now().toString(36)}`;
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return `local-${hash.toString(36)}`;
}
