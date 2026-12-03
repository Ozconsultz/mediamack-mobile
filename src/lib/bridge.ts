/** Typed access to the private Gistwheel bridge REST API. */

import { upgradeBridgeSession } from './auth';
import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { decodeEntities, sanitizeArticleHtml, stripHtml } from './html';
import { ApiError, requestData } from './http';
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

export interface BridgeNotification {
  id: string;
  rawId: number;
  source: 'buddynext' | 'jetonomy' | 'mvs';
  type: string;
  title: string;
  message: string;
  actor?: string;
  url?: string;
  createdAt: string;
  isUnread: boolean;
}

export interface BridgeNotificationPage {
  items: BridgeNotification[];
  unreadCount: number;
  errors: Array<{ source: string; message: string }>;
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
  'gmb_invalid_participant',
  'gmb_participant_not_found',
  'gmb_recipient_required',
  'gmb_conversation_create_failed',
  'gmb_upstream_http_error',
  'gmb_empty_message',
  'gmb_directory_unavailable',
  'mvs_unauthorized',
] as const;

function bridgeErrorCode(error: unknown): string | undefined {
  if (typeof error === 'string') return matchBridgeErrorCode(error);
  if (!error || typeof error !== 'object') return undefined;

  const record = error as Record<string, unknown>;
  const payload = record.payload as Record<string, unknown> | undefined;
  const payloadData = payload?.data as Record<string, unknown> | undefined;
  const candidates = [
    record.code,
    payload?.code,
    payloadData?.code,
    record.message,
    payload?.message,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const code = matchBridgeErrorCode(candidate);
    if (code) return code;
  }
  return undefined;
}

/** Keeps server-provided details useful without exposing tokens or user data. */
function safeServerDetail(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const message = error.message.trim();
  if (!message) return undefined;
  const cleaned = message
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/ExponentPushToken\[[^\]]+\]/g, 'ExponentPushToken[redacted]')
    .replace(/\bgmu_[A-Za-z0-9_-]{8,}\b/g, 'gmu_[redacted]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email redacted]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[redacted]')
    .slice(0, 180);
  return cleaned || undefined;
}

function matchBridgeErrorCode(value: string): string | undefined {
  return BRIDGE_ERROR_CODES.find((code) => value.toLowerCase().includes(code));
}

/** Converts bridge failures into short, user-facing messages (never raw tokens/codes). */
export function friendlyBridgeError(
  error: unknown,
  fallback = 'Messages are temporarily unavailable. Reconnect Gistwheel and try again.',
): string {
  const detail = safeServerDetail(error);
  const withDetail = (base: string) => (detail ? `${base} ${detail}` : base);

  switch (bridgeErrorCode(error)) {
    case 'gmb_unauthorized':
      return 'Your Gistwheel connection is no longer authorized. Reconnect Gistwheel to continue.';
    case 'mm_unauthorized':
      return 'Your Mediamack session is no longer authorized. Sign in again, then reconnect Gistwheel.';
    case 'gmb_bridge_token_expired':
      return 'Your Gistwheel connection has expired. Reconnect Gistwheel to continue.';
    case 'gmb_invalid_participant':
    case 'gmb_participant_not_found':
      return 'That member is no longer available. Search again and choose another member.';
    case 'gmb_recipient_required':
      return 'Choose a member and try again.';
    case 'gmb_empty_message':
      return 'Enter a message and try again.';
    case 'gmb_directory_unavailable':
      return withDetail('Member search is temporarily unavailable.');
    case 'gmb_conversation_create_failed':
      return withDetail('The messaging service did not create the conversation. Try again shortly.');
    case 'gmb_upstream_http_error':
    case 'mvs_unauthorized':
      return withDetail('The messaging service rejected the request.');
    default:
      return withDetail(fallback);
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
  const payload = await requestData<unknown>({
    path: `${NS}/messages/threads`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { tab: 'all', per_page: perPage, page },
    auth: true,
    signal,
  });
  const root = recordOf(payload) ?? {};
  const rawThreads = Array.isArray(root.items) ? root.items : [];
  return {
    threads: rawThreads
      .map((item) => normalizeBridgeThread(item))
      .filter((thread): thread is BridgeThread => Boolean(thread)),
    nextCursor: stringValue(root.nextCursor),
    hasMore: Boolean(root.hasMore),
    page: asPageNumber(root.page, 1),
    total: asPageNumber(root.total),
  };
}

/** Counts unread messages across the signed-in member's conversations. */
export async function getBridgeUnreadMessageCount(signal?: AbortSignal): Promise<number> {
  if (!(await ensureBridgeToken())) {
    throw new Error('Connect your Gistwheel account to load messages.');
  }

  const maxPages = 20;
  let unreadCount = 0;
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await getBridgeThreads({ page, perPage: 50, signal });
    unreadCount += result.threads.reduce(
      (total, thread) => total + Math.max(0, Number(thread.unreadCount ?? 0) || 0),
      0,
    );
    if (!result.hasMore) return unreadCount;
  }

  throw new Error('Unread message count could not be calculated because the inbox exceeded its page limit.');
}

/** Reads the unified activity inbox from BuddyNext, Jetonomy and MVS. */
export async function getBridgeNotifications({
  filter = 'all',
  limit = 100,
  signal,
}: {
  filter?: 'all' | 'unread';
  limit?: number;
  signal?: AbortSignal;
} = {}): Promise<BridgeNotificationPage> {
  if (!(await ensureBridgeToken())) {
    throw new Error('Connect your Gistwheel account to load activity notifications.');
  }
  const payload = await requestData<unknown>({
    path: `${NS}/notifications`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { filter, limit: Math.min(Math.max(limit, 1), 100) },
    auth: true,
    signal,
  });
  const root = recordOf(payload) ?? {};
  const items = Array.isArray(root.items)
    ? root.items
        .map(normalizeBridgeNotification)
        .filter((item): item is BridgeNotification => Boolean(item))
    : [];
  const errors = Array.isArray(root.errors)
    ? root.errors.flatMap((raw) => {
        const error = recordOf(raw);
        if (!error) return [];
        return [{
          source: stringValue(error.source) ?? 'unknown',
          message: stringValue(error.message) ?? 'A notification source is unavailable.',
        }];
      })
    : [];
  return {
    items,
    unreadCount: asPageNumber(root.unreadCount, items.filter((item) => item.isUnread).length),
    errors,
  };
}

/** Marks selected unified-inbox notifications read at their owning source. */
export async function markBridgeNotificationsRead(
  notifications: BridgeNotification[],
): Promise<void> {
  const bySource = new Map<string, number[]>();
  for (const notification of notifications) {
    if (!notification.isUnread || notification.rawId <= 0) continue;
    const ids = bySource.get(notification.source) ?? [];
    ids.push(notification.rawId);
    bySource.set(notification.source, ids);
  }
  const results = await Promise.all(
    Array.from(bySource, ([source, ids]) =>
      requestData<unknown>({
        path: `${NS}/notifications/read`,
        baseUrl: GISTWHEEL_API_ROOT,
        authStrategy: 'bridge',
        method: 'POST',
        auth: true,
        body: { source, ids },
      }),
    ),
  );
  const rejected = results.some((result) => {
    const root = recordOf(result);
    const sourceResults = recordOf(root?.results);
    const sourceResult = sourceResults ? Object.values(sourceResults)[0] : undefined;
    return recordOf(sourceResult)?.ok === false;
  });
  if (rejected) throw new Error('One or more activity sources could not be marked read.');
}

/** Normalizes bridge notification rows without exposing raw upstream records. */
export function normalizeBridgeNotification(raw: unknown): BridgeNotification | null {
  const record = recordOf(raw);
  if (!record) return null;
  const id = stringValue(record.id);
  const rawId = Number(record.rawId);
  const source = stringValue(record.source);
  if (
    !id ||
    !Number.isSafeInteger(rawId) ||
    rawId <= 0 ||
    (source !== 'buddynext' && source !== 'jetonomy' && source !== 'mvs')
  ) {
    return null;
  }
  const actor = recordOf(record.actor);
  const actorName = stringValue(actor?.displayName) ?? stringValue(actor?.name);
  return {
    id,
    rawId,
    source,
    type: stringValue(record.type) ?? '',
    title: stringValue(record.title) ?? '',
    message: stringValue(record.message) ?? '',
    ...(actorName ? { actor: actorName } : {}),
    ...(stringValue(record.url) ? { url: stringValue(record.url) } : {}),
    createdAt: stringValue(record.createdAt) ?? '',
    isUnread: record.isUnread === true,
  };
}

/** Converts one loose thread row into the app contract, or drops malformed rows. */
export function normalizeBridgeThread(raw: unknown): BridgeThread | null {
  const record = recordOf(raw);
  if (!record) return null;

  const id = idValue(firstDefined(record, ['id', 'thread_id', 'conversation_id']));
  const numericId = typeof id === 'number' ? id : Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;

  const rawParticipants = firstDefined(record, ['participants', 'members', 'users']);
  const participants = Array.isArray(rawParticipants)
    ? rawParticipants
        .map((person) => normalizeBridgeMember(person))
        .filter((person): person is BridgeMember => Boolean(person))
    : [];

  return {
    ...record,
    id: numericId,
    title: stringValue(firstDefined(record, ['title', 'subject', 'name'])) ?? '',
    preview: stringValue(firstDefined(record, ['preview', 'excerpt', 'last_message', 'lastMessage'])) ?? '',
    lastActivity: stringValue(firstDefined(record, ['lastActivity', 'last_activity', 'updatedAt', 'updated_at'])) ?? '',
    unreadCount: asPageNumber(firstDefined(record, ['unreadCount', 'unread_count'])),
    participants,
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
  const payload = await requestData<unknown>({
    path: `${NS}/messages/threads/${id}`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { before, per_page: perPage },
    auth: true,
    signal,
  });
  const root = recordOf(payload) ?? {};
  return {
    messages: normalizeBridgeMessages(payload),
    nextCursor: stringValue(root.nextCursor),
    hasMore: Boolean(root.hasMore),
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

export interface BridgeDirectoryMember extends BridgeMember {
  /** Optional site label supplied by the bridge; never an email address. */
  source?: string;
}

/**
 * Searches the bridge-owned directory across both sites. Only public display
 * names and avatars are copied into the app; emails and private profile data
 * are intentionally dropped even if an older bridge returns them.
 */
export async function searchBridgeMembers({
  query,
  perPage = 20,
  signal,
}: {
  query: string;
  perPage?: number;
  signal?: AbortSignal;
}): Promise<BridgeDirectoryMember[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  const payload = await requestData<unknown>({
    path: `${NS}/members/search`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { search: term, per_page: perPage },
    auth: true,
    signal,
  });
  return memberCollection(payload)
    .map((entry) => sanitizeDirectoryMember(entry))
    .filter((member): member is BridgeDirectoryMember => Boolean(member));
}

/** Starts a conversation, optionally with its first message, via the bridge. */
export async function createBridgeConversation(input: {
  recipientId: number | string;
  initialMessage?: string;
}): Promise<number> {
  const payload = await requestData<unknown>({
    path: `${NS}/messages/conversations`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    method: 'POST',
    auth: true,
    body: {
      recipient_id: input.recipientId,
      message: input.initialMessage?.trim() || undefined,
    },
  });
  const root = recordOf(payload) ?? {};
  const rawId = idValue(
    firstDefined(root, ['id', 'thread_id', 'conversation_id', 'threadId', 'conversationId']),
  );
  const id = typeof rawId === 'number' ? rawId : Number(rawId);
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error('The conversation could not be opened. Please try again.');
  }
  return id;
}

/** Best-effort read receipt so unread badges and notification badges settle. */
export async function markBridgeThreadRead(id: number): Promise<void> {
  if (!Number.isFinite(id) || id <= 0) return;
  await requestData({
    path: `${NS}/messages/threads/${id}/read`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    method: 'POST',
    auth: true,
    body: {},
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

  const senderId = idValue(firstDefined(record, SENDER_ID_PATHS));
  const author = normalizeBridgeMember(firstDefined(record, AUTHOR_PATHS)) ?? {};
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

function memberCollection(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const record = recordOf(value);
  if (!record) return [];
  for (const key of ['items', 'members', 'users', 'results', 'data']) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  const data = recordOf(record.data);
  for (const key of ['items', 'members', 'users']) {
    if (Array.isArray(data?.[key])) return data?.[key] as unknown[];
  }
  return [];
}

function sanitizeDirectoryMember(raw: unknown): BridgeDirectoryMember | null {
  const member = normalizeBridgeMember(raw);
  if (!member) return null;
  const displayName = stringValue(member.displayName) || stringValue(member.name);
  if (!displayName) return null;

  const clean: BridgeDirectoryMember = { displayName, name: displayName };
  const id = idValue(member.id);
  if (id !== undefined) clean.id = id;
  if (member.avatarUrl) clean.avatarUrl = stringValue(member.avatarUrl);
  const source = stringValue(firstDefined(member, ['source', 'site', 'network', 'origin']));
  if (source) clean.source = source;
  return clean;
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

function normalizeBridgeMember(raw: unknown): BridgeMember | null {
  if (typeof raw === 'string' || typeof raw === 'number') {
    const label = stringValue(raw);
    return label ? { displayName: label, name: label } : null;
  }

  const record = recordOf(raw);
  if (!record) return null;

  const member: BridgeMember = { ...record };
  const id = idValue(
    firstDefined(record, [
      'id',
      'user_id',
      'sender_id',
      'member_id',
      'author_id',
      'userId',
      'senderId',
      'user.id',
      'member.id',
      'data.id',
    ]),
  );
  const firstName = stringValue(firstDefined(record, ['firstName', 'first_name', 'given_name']));
  const lastName = stringValue(firstDefined(record, ['lastName', 'last_name', 'family_name']));
  const combinedName = [firstName, lastName].filter(Boolean).join(' ');
  const displayName =
    stringValue(
      firstDefined(record, [
        'displayName',
        'display_name',
        'display',
        'name',
        'username',
        'user_name',
        'user_login',
        'user_nicename',
        'nickname',
        'fullName',
        'full_name',
        'author.displayName',
        'author.display_name',
        'author.name',
        'user.displayName',
        'user.display_name',
        'user.name',
        'member.displayName',
        'member.name',
      ]),
    ) || combinedName;
  const avatarUrl = stringValue(
    firstDefined(record, [
      'avatarUrl',
      'avatar_url',
      'avatar',
      'image',
      'photo',
      'profileImage',
      'profile_image',
      'user.avatarUrl',
      'member.avatarUrl',
      'avatar.urls.full',
    ]),
  );
  if (id !== undefined) member.id = id;
  if (displayName) {
    member.displayName = displayName;
    if (!member.name) member.name = displayName;
  }
  if (avatarUrl) member.avatarUrl = avatarUrl;
  return member;
}

function asPageNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : fallback;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : fallback;
  }
  return fallback;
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

function escapeHtml(value: unknown): string {
  return (stringValue(value) ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fallbackKey(value: unknown): string {
  const text = stringValue(value) ?? '';
  if (!text) return `local-${Date.now().toString(36)}`;
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return `local-${hash.toString(36)}`;
}
