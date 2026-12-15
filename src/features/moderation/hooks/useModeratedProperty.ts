import { useQuery } from '@tanstack/react-query';
import { moderationKeys } from '../api/keys';
import { useModerationApi } from './useModerationApi';

/** Ficha de un inmueble de la cola (`GET /v1/properties/{id}`). */
export function useModeratedProperty(id: string) {
  const api = useModerationApi();
  return useQuery({
    queryKey: moderationKeys.property(id),
    queryFn: ({ signal }) => api.property(id, signal),
  });
}
