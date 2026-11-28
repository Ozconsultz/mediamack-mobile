/** Typed access to the private Gistwheel bridge REST API. */

import { GISTWHEEL_API_ROOT } from './gistwheelFeed';
import { requestData } from './http';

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
