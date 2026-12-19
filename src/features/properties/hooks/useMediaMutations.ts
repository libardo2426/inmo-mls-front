import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MediaLinksBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import type { MediaKind } from '../api/uploads-api';
import { useUploadsApi } from './useUploadsApi';

/** Reordenar, borrar y enlazar medios; cada una refresca la ficha al terminar. */
export function useMediaMutations(propertyId: string) {
  const api = useUploadsApi();
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: propertyKeys.all });
  const reorder = useMutation({
    mutationFn: (input: { kind: MediaKind; mediaIds: string[] }) =>
      api.reorderMedia(propertyId, input.kind, input.mediaIds),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (mediaId: string) => api.deleteMedia(mediaId),
    onSuccess,
  });
  const setLinks = useMutation({
    mutationFn: (body: MediaLinksBody) => api.setMediaLinks(propertyId, body),
    onSuccess,
  });
  return { reorder, remove, setLinks };
}
