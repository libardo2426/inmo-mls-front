import { useMemo } from 'react';
import { useHttpClient } from '@/app/app-context';
import { createModerationApi, type ModerationApi } from '../api/moderation-api';

export function useModerationApi(): ModerationApi {
  const http = useHttpClient();
  return useMemo(() => createModerationApi(http), [http]);
}
