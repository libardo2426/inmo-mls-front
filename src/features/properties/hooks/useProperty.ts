import { useQuery } from '@tanstack/react-query';
import type { PropertyDetail } from '../api/property-detail-schema';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Ficha de un inmueble (`GET /v1/properties/{id}`); `refetchInterval` sirve para el polling de medios. */
export function useProperty(
  id: string,
  options: {
    refetchInterval?: number | false | ((data: PropertyDetail | undefined) => number | false);
  } = {},
) {
  const api = usePropertiesApi();
  return useQuery({
    queryKey: propertyKeys.detail(id),
    queryFn: ({ signal }) => api.get(id, signal),
    ...(options.refetchInterval !== undefined
      ? {
          refetchInterval:
            typeof options.refetchInterval === 'function'
              ? (query: { state: { data: PropertyDetail | undefined } }) =>
                  (options.refetchInterval as (d: PropertyDetail | undefined) => number | false)(
                    query.state.data,
                  )
              : options.refetchInterval,
        }
      : {}),
  });
}
