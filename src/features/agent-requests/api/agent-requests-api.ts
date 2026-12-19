import type { HttpClient } from '@/lib/http';
import {
  agentRequestPageSchema,
  agentRequestSchema,
  type AgentRequest,
  type AgentRequestPage,
  type AgentRequestStatus,
  type CreateAgentRequestBody,
} from '@/lib/api/schemas';

export type Inbox = 'received' | 'sent';

export type AgentRequestListInput = {
  status?: AgentRequestStatus | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
  signal?: AbortSignal | undefined;
};

export type AgentRequestsApi = {
  list(inbox: Inbox, input?: AgentRequestListInput): Promise<AgentRequestPage>;
  create(body: CreateAgentRequestBody): Promise<AgentRequest>;
  answer(id: string, response: string): Promise<AgentRequest>;
  close(id: string): Promise<AgentRequest>;
};

/** Cliente de `/v1/agent-requests*` sobre el cliente HTTP único. */
export function createAgentRequestsApi(http: HttpClient): AgentRequestsApi {
  const path = (id: string, action: 'answer' | 'close') =>
    `/agent-requests/${encodeURIComponent(id)}/${action}`;
  return {
    list: (inbox, { status, cursor, limit, signal } = {}) =>
      http.request({
        host: 'country',
        path: `/agent-requests/${inbox}`,
        query: { status, cursor, limit },
        schema: agentRequestPageSchema,
        ...(signal ? { signal } : {}),
      }),
    create: (body) =>
      http.request({
        host: 'country',
        path: '/agent-requests',
        method: 'POST',
        body,
        schema: agentRequestSchema,
      }),
    answer: (id, response) =>
      http.request({
        host: 'country',
        path: path(id, 'answer'),
        method: 'POST',
        body: { response },
        schema: agentRequestSchema,
      }),
    close: (id) =>
      http.request({
        host: 'country',
        path: path(id, 'close'),
        method: 'POST',
        schema: agentRequestSchema,
      }),
  };
}
