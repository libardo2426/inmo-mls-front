import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UpdatePropertyBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Edición parcial de los datos del inmueble (`PATCH /v1/properties/{id}`). */
export function useUpdateProperty(id: string) {
  const api = usePropertiesApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePropertyBody) => api.update(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: propertyKeys.all }),
  });
}
