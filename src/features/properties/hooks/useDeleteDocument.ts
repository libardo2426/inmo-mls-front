import { useMutation, useQueryClient } from '@tanstack/react-query';
import { propertyKeys } from '../api/keys';
import { useUploadsApi } from './useUploadsApi';

/** Borra un documento y refresca la ficha. */
export function useDeleteDocument(propertyId: string) {
  const api = useUploadsApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => api.deleteDocument(documentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: propertyKeys.detail(propertyId) }),
  });
}
