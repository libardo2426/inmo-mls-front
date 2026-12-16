import { z } from 'zod';
import {
  agencyApplicationResponseSchema,
  agencyWithWarningsSchema,
  type AgencyApplication,
  type AgencyWithWarnings,
  type RegisterAgencyBody,
  type UpdateAgencyBody,
} from '@/lib/api/schemas';
import type { HttpClient } from '@/lib/http';

/** Cuerpo vacío (204). */
const noContent = z.void();

/** Cliente de la solicitud de la propia inmobiliaria . */
export function createOnboardingApi(http: HttpClient) {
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
  };
}
