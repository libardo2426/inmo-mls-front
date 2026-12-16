import { useMemo } from 'react';
import { useHttpClient } from '@/app/app-context';
import { createOnboardingApi } from '../api/onboarding-api';

export function useOnboardingApi() {
  const http = useHttpClient();
  return useMemo(() => createOnboardingApi(http), [http]);
}
