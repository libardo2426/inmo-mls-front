import { useQuery } from '@tanstack/react-query';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Grupos de campos y características de un tipo de inmueble, con sus etiquetas. */
export function usePropertyDefinitions(code: string) {
  const api = usePropertiesApi();
  return useQuery({
    queryKey: propertyKeys.definitions(code),
    queryFn: ({ signal }) => api.definitions(code, signal),
    staleTime: 5 * 60_000,
    retry: false,
    enabled: code !== '',
  });
}
