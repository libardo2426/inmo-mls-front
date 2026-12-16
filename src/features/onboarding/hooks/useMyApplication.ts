import { useQuery } from '@tanstack/react-query';
import { useOnboardingApi } from './useOnboardingApi';

export const applicationKey = (agencyId: string) =>
  ['onboarding', 'application', agencyId] as const;

/** La solicitud de la propia inmobiliaria (`GET /v1/agencies/:id`). */
export function useMyApplication(agencyId: string, enabled = true) {
  const api = useOnboardingApi();
  return useQuery({
    queryKey: applicationKey(agencyId),
    queryFn: ({ signal }) => api.get(agencyId, signal),
    enabled,
    retry: false,
  });
}
