import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { AgentRequestStatus } from '@/lib/api/schemas';
import type { Inbox } from '../api/agent-requests-api';
import { agentRequestKeys } from '../api/keys';
import { useAgentRequestsApi } from './useAgentRequestsApi';

export const AGENT_REQUESTS_PAGE_SIZE = 20;

/** Una página de una bandeja: el estado y el cursor vienen de la URL. */
export function useAgentRequests(
  inbox: Inbox,
  { status, cursor }: { status?: AgentRequestStatus | undefined; cursor?: string | undefined },
) {
  const api = useAgentRequestsApi();
  return useQuery({
    queryKey: agentRequestKeys.list(inbox, status, cursor),
    queryFn: ({ signal }) =>
      api.list(inbox, { status, cursor, limit: AGENT_REQUESTS_PAGE_SIZE, signal }),
    placeholderData: keepPreviousData,
  });
}
