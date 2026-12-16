import { useMemo } from 'react';
import { useAppConfig, useHttpClient } from '@/app/app-context';
import { createOnboardingApi } from '../api/onboarding-api';

export function useOnboardingApi() {
  const http = useHttpClient();
  // El país sale de la configuración: quien registra aún no tiene membresía.
  const country = useAppConfig().TENANT_CODE;
  return useMemo(() => createOnboardingApi(http, country), [http, country]);
}
