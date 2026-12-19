import { useMemo } from 'react';
import { useHttpClient } from '@/app/app-context';
import { createAgentRequestsApi, type AgentRequestsApi } from '../api/agent-requests-api';

export function useAgentRequestsApi(): AgentRequestsApi {
  const http = useHttpClient();
  return useMemo(() => createAgentRequestsApi(http), [http]);
}
