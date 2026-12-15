import { useMutation, useQueryClient } from '@tanstack/react-query';
import { agencyKeys } from '../api/keys';
import { isLifecycleConflict } from '../messages';
import type { LifecycleAction } from '../review-rules';
import { useAgenciesApi } from './useAgenciesApi';

export const LIFECYCLE_MUTATION_KEY = ['agencies', 'lifecycle'] as const;

export type LifecycleInput = { id: string; action: LifecycleAction; reason?: string };

/** Suspender o reactivar. Al terminar (o si el estado ya había cambiado) invalida el caché de agencias. */
export function useLifecycleAgency() {
  const api = useAgenciesApi();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: agencyKeys.all });

  return useMutation({
    mutationKey: LIFECYCLE_MUTATION_KEY,
    mutationFn: ({ id, action, reason = '' }: LifecycleInput) =>
      action === 'suspend' ? api.suspend(id, reason) : api.reactivate(id),
    onSuccess: invalidate,
    onError: (error) => {
      if (isLifecycleConflict(error)) void invalidate();
    },
  });
}
