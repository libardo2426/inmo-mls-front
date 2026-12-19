import { useQuery } from '@tanstack/react-query';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Ficha de un inmueble (`GET /v1/properties/{id}`); `refetchInterval` sirve para el polling de medios. */
export function useProperty(id: string, options: { refetchInterval?: number | false } = {}) {
  const api = usePropertiesApi();
  return useQuery({
    queryKey: propertyKeys.detail(id),
    queryFn: ({ signal }) => api.get(id, signal),
    ...(options.refetchInterval !== undefined ? { refetchInterval: options.refetchInterval } : {}),
  });
}
