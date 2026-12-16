import { useQuery } from '@tanstack/react-query';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Tipos de inmueble del país, con su etiqueta. */
export function usePropertyTypes() {
  const api = usePropertiesApi();
  return useQuery({
    queryKey: propertyKeys.types,
    queryFn: ({ signal }) => api.types(signal),
    staleTime: 5 * 60_000,
  });
}
