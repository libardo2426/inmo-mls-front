import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { DocumentUploadBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import { uploadErrorText } from '../messages';
import { uploadReducer, validateFile, type UploadItem } from '../upload-machine';
import { useMediaProcessing } from './useMediaProcessing';
import { useUploadsApi } from './useUploadsApi';

export const MAX_PARALLEL_UPLOADS = 3;

export type UploadTarget =
  | { kind: 'media'; mediaKind: 'photo' | 'floor_plan' }
  | {
      kind: 'document';
      meta: {
        kind: DocumentUploadBody['kind'];
        visibility: 'agency' | 'property_agencies';
        mandateId?: string;
      };
    };

type Queued = { file: File; target: UploadTarget };

/**
 * Cola de subidas de un inmueble: ticket → PUT a la URL prefirmada → confirmación → (medios) espera
 * del worker. Hasta 3 en paralelo; el destino se toma al agregar el archivo, no al subirlo.
 */
export function useUploadQueue(
  propertyId: string,
  target: UploadTarget,
  options: { pollMs?: number } = {},
) {
  const api = useUploadsApi();
  const queryClient = useQueryClient();
  const [items, dispatch] = useReducer(uploadReducer, [] as UploadItem[]);
  const queued = useRef(new Map<string, Queued>());
  const running = useRef(new Set<string>());
  const counter = useRef(0);

  useMediaProcessing(propertyId, items, dispatch, options.pollMs);

  const run = useCallback(
    async (key: string) => {
      const entry = queued.current.get(key);
      if (!entry) return;
      const { file, target: where } = entry;
      try {
        const ticket =
          where.kind === 'media'
            ? await api.requestMediaUpload(propertyId, {
                kind: where.mediaKind,
                contentType: file.type,
                size: file.size,
              })
            : await api.requestDocumentUpload(propertyId, {
                kind: where.meta.kind,
                visibility: where.meta.visibility,
                ...(where.meta.mandateId ? { mandateId: where.meta.mandateId } : {}),
                fileName: file.name,
                contentType: file.type,
                size: file.size,
              });
        dispatch({ type: 'ticket', key, serverId: ticket.id });
        await api.uploadToPresignedUrl(ticket, file);
        dispatch({ type: 'uploaded', key });
        if (where.kind === 'media') {
          await api.completeMedia(ticket.id);
          dispatch({ type: 'completed', key, now: Date.now() });
        } else {
          await api.completeDocument(ticket.id);
          dispatch({ type: 'ready', key });
        }
        await queryClient.invalidateQueries({ queryKey: propertyKeys.detail(propertyId) });
      } catch (error) {
        dispatch({ type: 'failed', key, error: uploadErrorText(error) });
      } finally {
        running.current.delete(key);
      }
    },
    [api, propertyId, queryClient],
  );

  useEffect(() => {
    const active = items.filter(
      (i) => i.status === 'uploading' || i.status === 'completing',
    ).length;
    let slots = MAX_PARALLEL_UPLOADS - active;
    for (const item of items) {
      if (slots <= 0) break;
      if (item.status !== 'queued' || running.current.has(item.key)) continue;
      slots -= 1;
      running.current.add(item.key);
      dispatch({ type: 'start', key: item.key });
      void run(item.key);
    }
  }, [items, run]);

  const add = useCallback(
    (files: File[]) => {
      for (const file of files) {
        counter.current += 1;
        const key = `upload-${counter.current}`;
        const error = validateFile(file, target.kind);
        queued.current.set(key, { file, target });
        dispatch(
          error === null
            ? { type: 'add', key, fileName: file.name }
            : { type: 'add', key, fileName: file.name, error },
        );
      }
    },
    [target],
  );

  const retry = useCallback(
    (key: string) => {
      const item = items.find((i) => i.key === key);
      const entry = queued.current.get(key);
      if (!item || item.invalid || !entry) return;
      // El intento anterior ya creó un registro en el servidor: se borra para no dejar huérfanos
      // ni fotos duplicadas. Si falla, no importa: el reintento sigue con un ticket nuevo.
      if (item.serverId) {
        const removal =
          entry.target.kind === 'media'
            ? api.deleteMedia(item.serverId)
            : api.deleteDocument(item.serverId);
        void removal
          .catch(() => undefined)
          .then(() => queryClient.invalidateQueries({ queryKey: propertyKeys.detail(propertyId) }));
      }
      dispatch({ type: 'retry', key });
    },
    [items, api, queryClient, propertyId],
  );
  const dismiss = useCallback((key: string) => {
    queued.current.delete(key);
    dispatch({ type: 'dismiss', key });
  }, []);

  return { items, add, retry, dismiss };
}
