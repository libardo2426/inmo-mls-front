import type { AgentRequestStatus } from '@/lib/api/schemas';
import type { Inbox } from './agent-requests-api';

/** Claves de caché de TanStack Query para solicitudes entre agentes. */
export const agentRequestKeys = {
  all: ['agent-requests'] as const,
  list: (inbox: Inbox, status: AgentRequestStatus | undefined, cursor: string | undefined) =>
    ['agent-requests', 'list', inbox, status ?? 'all', cursor ?? null] as const,
};
