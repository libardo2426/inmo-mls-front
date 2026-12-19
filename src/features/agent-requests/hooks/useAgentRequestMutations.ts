import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/http';
import type { CreateAgentRequestBody } from '@/lib/api/schemas';
import { agentRequestKeys } from '../api/keys';
import { useAgentRequestsApi } from './useAgentRequestsApi';

/** Refresca las listas al terminar bien y, para responder y cerrar, cuando otra persona ya cambió el estado (409). */
function useRefresh(refreshOnConflict: boolean) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: agentRequestKeys.all });
  return {
    onSuccess: refresh,
    onError: (error: unknown) => {
      if (refreshOnConflict && error instanceof ApiError && error.status === 409) void refresh();
    },
  };
}

export function useCreateAgentRequest() {
  const api = useAgentRequestsApi();
  return useMutation({
    mutationFn: (body: CreateAgentRequestBody) => api.create(body),
    ...useRefresh(false),
  });
}

export function useAnswerAgentRequest() {
  const api = useAgentRequestsApi();
  return useMutation({
    mutationFn: (input: { id: string; response: string }) => api.answer(input.id, input.response),
    ...useRefresh(true),
  });
}

export function useCloseAgentRequest() {
  const api = useAgentRequestsApi();
  return useMutation({ mutationFn: (id: string) => api.close(id), ...useRefresh(true) });
}
