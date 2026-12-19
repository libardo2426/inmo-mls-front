import { useMemo } from 'react';
import { useHttpClient } from '@/app/app-context';
import { createUploadsApi, type UploadsApi } from '../api/uploads-api';

export function useUploadsApi(): UploadsApi {
  const http = useHttpClient();
  return useMemo(() => createUploadsApi(http), [http]);
}
