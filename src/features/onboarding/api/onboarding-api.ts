import { z } from 'zod';
import {
  agencyApplicationResponseSchema,
  agencyWithWarningsSchema,
  territoryPageResponseSchema,
  type AgencyApplication,
  type AgencyWithWarnings,
  type RegisterAgencyBody,
  type UpdateAgencyBody,
} from '@/lib/api/schemas';
import type { HttpClient } from '@/lib/http';
import { fetchTerritoryUnits } from '@/lib/territory/territory-api';

export type MunicipalityOption = { code: string; label: string };

/** Cuerpo vacío (204). */
const noContent = z.void();

/** Cliente de la solicitud de la propia inmobiliaria y del buscador de municipios. */
export function createOnboardingApi(http: HttpClient, country: string) {
  const path = (id: string) => `/agencies/${encodeURIComponent(id)}`;

  return {
    register: (body: RegisterAgencyBody): Promise<AgencyWithWarnings> =>
      http.request({
        host: 'country',
        path: '/agencies',
        method: 'POST',
        body,
        schema: agencyWithWarningsSchema,
      }),
    get: (id: string, signal?: AbortSignal): Promise<AgencyApplication> =>
      http.request({
        host: 'country',
        path: path(id),
        schema: agencyApplicationResponseSchema,
        ...(signal ? { signal } : {}),
      }),
    update: (id: string, body: UpdateAgencyBody): Promise<AgencyWithWarnings> =>
      http.request({
        host: 'country',
        path: path(id),
        method: 'PATCH',
        body,
        schema: agencyWithWarningsSchema,
      }),
    resubmit: async (id: string): Promise<void> => {
      await http.request({
        host: 'country',
        path: `${path(id)}/resubmit`,
        method: 'POST',
        schema: noContent,
      });
    },
    searchMunicipalities: async (
      q: string,
      signal?: AbortSignal,
    ): Promise<MunicipalityOption[]> => {
      const page = await http.request({
        host: 'country',
        path: `/territory/units/${encodeURIComponent(country)}/municipality`,
        query: { q, limit: 20 },
        schema: territoryPageResponseSchema,
        ...(signal ? { signal } : {}),
      });
      const parents = page.items.flatMap((item) => (item.parentCode ? [item.parentCode] : []));
      // El departamento solo desambigua: si no se puede resolver, se muestra el municipio solo.
      const departments = await fetchTerritoryUnits(
        http,
        country,
        'department',
        parents,
        signal,
      ).catch(() => new Map<string, { name: string }>());
      return page.items.map((item) => {
        const department = item.parentCode ? departments.get(item.parentCode)?.name : undefined;
        return { code: item.code, label: department ? `${item.name}, ${department}` : item.name };
      });
    },
  };
}
