import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { propertyKeys } from '../api/keys';
import type { PropertyFilters } from '../model';
import { usePropertiesApi } from './usePropertiesApi';

export const PROPERTIES_PAGE_SIZE = 24;

/** Una página del listado: los filtros y el cursor vienen de la URL. */
export function useProperties(filters: PropertyFilters) {
  const api = usePropertiesApi();
  return useQuery({
    queryKey: propertyKeys.list(filters),
    queryFn: ({ signal }) => api.list({ ...filters, limit: PROPERTIES_PAGE_SIZE, signal }),
    placeholderData: keepPreviousData,
  });
}
