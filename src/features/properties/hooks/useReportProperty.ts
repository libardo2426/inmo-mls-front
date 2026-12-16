import { useMutation } from '@tanstack/react-query';
import type { CreateReportBody } from '@/lib/api/schemas';
import { usePropertiesApi } from './usePropertiesApi';

/** Crea un reporte sobre la ficha (`POST /v1/properties/{id}/reports`). */
export function useReportProperty(propertyId: string) {
  const api = usePropertiesApi();
  return useMutation({
    mutationFn: (body: CreateReportBody) => api.report(propertyId, body),
  });
}
