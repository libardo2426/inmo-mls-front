import { useEffect } from 'react';
import { processingInterval, type UploadEvent, type UploadItem } from '../upload-machine';
import { useProperty } from './useProperty';

/**
 * Mientras algún archivo espera al worker, consulta el detalle (que ya está tipado: `media.pending`,
 * `photos` y `floorPlans`) y le cuenta al reductor qué cambió. Sin archivos en `processing` no consulta.
 */
export function useMediaProcessing(
  propertyId: string,
  items: readonly UploadItem[],
  dispatch: (event: UploadEvent) => void,
  pollMs?: number,
): void {
  const interval = processingInterval(items, pollMs);
  const { data, dataUpdatedAt } = useProperty(propertyId, { refetchInterval: interval });
  useEffect(() => {
    if (!data) return;
    dispatch({
      type: 'serverState',
      pending: data.media.pending,
      readyIds: [...data.media.photos, ...data.media.floorPlans].map((m) => m.id),
      now: Date.now(),
    });
    // `dataUpdatedAt` y no `data`: un refetch sin cambios conserva la referencia y aun así hay que
    // reevaluar el tope de tiempo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataUpdatedAt]);
}
