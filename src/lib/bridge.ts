/** Typed access to the private Gistwheel bridge REST API. */

import { upgradeBridgeSession } from './auth';
import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';
import { getBridgeToken } from './token';

const NS = '/gistwheel-bridge/v1';

export interface BridgeMember {
  id?: number;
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
  content?: string;
  contentHtml?: string;
  createdAt?: string;
  author?: BridgeMember;
  viewerState?: { isMine?: boolean; [key: string]: unknown };
  [key: string]: unknown;
}

interface Collection<T> {
  items?: T[];
  messages?: T[];
  nextCursor?: string;
  hasMore?: boolean;
  page?: number;
  totalPages?: number;
  source?: string;
  threadId?: number;
}

export interface BridgeThreadPage {
  threads: BridgeThread[];
  nextCursor?: string;
  hasMore: boolean;
}

export interface BridgeMessagePage {
  messages: BridgeMessage[];
  nextCursor?: string;
  hasMore: boolean;
}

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

export async function getBridgeThreads(signal?: AbortSignal): Promise<BridgeThreadPage> {
  const payload = await requestData<Collection<BridgeThread>>({
    path: `${NS}/messages/threads`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { tab: 'all', per_page: 30 },
    auth: true,
    signal,
  });
  return {
    threads: payload.items ?? [],
    nextCursor: payload.nextCursor,
    hasMore: Boolean(payload.hasMore),
  };
}

export async function getBridgeThread(
  id: number,
  before?: string,
  signal?: AbortSignal,
): Promise<BridgeMessagePage> {
  const payload = await requestData<Collection<BridgeMessage>>({
    path: `${NS}/messages/threads/${id}`,
    baseUrl: GISTWHEEL_API_ROOT,
    authStrategy: 'bridge',
    query: { before, per_page: 30 },
    auth: true,
    signal,
  });
  return {
    messages: payload.items ?? payload.messages ?? [],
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

export function messageText(message: BridgeMessage): string {
  return String(
    message.message ??
      message.content ??
      (typeof message.contentHtml === 'string'
        ? message.contentHtml.replace(/<[^>]*>/g, '')
        : ''),
  );
}
