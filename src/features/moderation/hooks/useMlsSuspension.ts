import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/http';
import { moderationKeys } from '../api/keys';
import type { SuspensionAction } from '../model';
import { useModerationApi } from './useModerationApi';

export const SUSPENSION_MUTATION_KEY = ['moderation', 'mls-suspension'] as const;

type SuspensionInput = { propertyId: string; action: SuspensionAction; reason?: string };

/** Suspender o levantar la suspensión de una ficha. Refresca la ficha, la cola y las métricas. */
export function useMlsSuspension() {
  const api = useModerationApi();
  const queryClient = useQueryClient();
  // `moderationKeys.all` incluye la ficha del panel; `['properties']` es la caché del módulo de
  // inmuebles (listado y ficha), que no se puede importar desde otra feature.
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['properties'] }),
      queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
    ]);

  return useMutation({
    mutationKey: SUSPENSION_MUTATION_KEY,
    mutationFn: ({ propertyId, action, reason = '' }: SuspensionInput) =>
      action === 'suspend'
        ? api.suspendProperty(propertyId, reason)
        : api.liftSuspension(propertyId),
    onSuccess: invalidate,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) void invalidate();
    },
  });
}
