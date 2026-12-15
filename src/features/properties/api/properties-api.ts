import type { HttpClient } from '@/lib/http';
import type { PropertyFilters } from '../model';
import { propertyDetailSchema, type PropertyDetail } from './property-detail-schema';
import { propertyListPageSchema, type PropertyListPage } from '@/lib/api/schemas';

export type PropertyListInput = PropertyFilters & {
  limit?: number;
  cursor?: string;
  signal?: AbortSignal;
};

export type PropertiesApi = {
  list(input?: PropertyListInput): Promise<PropertyListPage>;
  get(id: string, signal?: AbortSignal): Promise<PropertyDetail>;
};

/** Cliente de `/v1/properties*` (solo lectura) sobre el cliente HTTP único. */
export function createPropertiesApi(http: HttpClient): PropertiesApi {
  return {
    list: ({ type, status, territory, agency, limit, cursor, signal } = {}) =>
      http.request({
        host: 'country',
        path: '/properties',
        query: {
          propertyType: type,
          status,
          territorialUnitCode: territory,
          agencyId: agency,
          limit,
          cursor,
        },
        schema: propertyListPageSchema,
        ...(signal ? { signal } : {}),
      }),
    get: (id, signal) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}`,
        schema: propertyDetailSchema,
        ...(signal ? { signal } : {}),
      }),
  };
}
