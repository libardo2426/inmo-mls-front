import { useQuery } from '@tanstack/react-query';
import { moderationKeys } from '../api/keys';
import { useModerationApi } from './useModerationApi';

export function useModerationMetrics() {
  const api = useModerationApi();
  return useQuery({
    queryKey: moderationKeys.metrics,
    queryFn: ({ signal }) => api.metrics(signal),
  });
}
