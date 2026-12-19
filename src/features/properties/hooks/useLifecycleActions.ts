import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ClosePropertyBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import type { LifecycleTransition } from '../api/properties-api';
import { usePropertiesApi } from './usePropertiesApi';

/** Transiciones del ciclo de vida y cierre de un inmueble; la operación habilitada es la venta. */
export function useLifecycleActions(id: string) {
  const api = usePropertiesApi();
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: propertyKeys.all });
  const transition = useMutation({
    mutationFn: (action: LifecycleTransition) => api.transition(id, action, 'sale'),
    onSuccess,
  });
  const close = useMutation({
    mutationFn: (body: ClosePropertyBody) => api.close(id, body),
    onSuccess,
  });
  return { transition, close };
}
