import { es } from '@/lib/i18n/es';

const t = es.properties.uploads;

export type UploadStatus =
  'queued' | 'uploading' | 'completing' | 'processing' | 'ready' | 'rejected' | 'failed';

export type UploadItem = {
  key: string;
  fileName: string;
  status: UploadStatus;
  /** Id del medio o documento en el servidor (llega con el ticket). */
  serverId?: string;
  error?: string;
  /** El archivo no pasó la validación local: no hay nada que reintentar, solo quitarlo. */
  invalid?: boolean;
  /** Instante (ms) en que pasó a `processing`, para el tope de tiempo. */
  startedAt?: number;
};

export type UploadEvent =
  | { type: 'add'; key: string; fileName: string; error?: string }
  | { type: 'start'; key: string }
  | { type: 'ticket'; key: string; serverId: string }
  | { type: 'uploaded'; key: string }
  | { type: 'completed'; key: string; now: number }
  | { type: 'ready'; key: string }
  | { type: 'failed'; key: string; error: string }
  | { type: 'retry'; key: string }
  | { type: 'dismiss'; key: string }
  | {
      type: 'serverState';
      pending: readonly { id: string; status: string }[];
      readyIds: readonly string[];
      now: number;
    };

/** Tope de espera del worker por archivo. */
export const PROCESSING_TIMEOUT_MS = 120_000;
export const PROCESSING_POLL_MS = 2500;

const patch = (items: UploadItem[], key: string, change: (item: UploadItem) => UploadItem) =>
  items.map((item) => (item.key === key ? change(item) : item));

export function uploadReducer(items: UploadItem[], event: UploadEvent): UploadItem[] {
  switch (event.type) {
    case 'add':
      return [
        ...items,
        event.error === undefined
          ? { key: event.key, fileName: event.fileName, status: 'queued' }
          : {
              key: event.key,
              fileName: event.fileName,
              status: 'failed',
              error: event.error,
              invalid: true,
            },
      ];
    case 'start':
      return patch(items, event.key, (i) => ({ ...i, status: 'uploading' }));
    case 'ticket':
      return patch(items, event.key, (i) => ({ ...i, serverId: event.serverId }));
    case 'uploaded':
      return patch(items, event.key, (i) => ({ ...i, status: 'completing' }));
    case 'completed':
      return patch(items, event.key, (i) => ({ ...i, status: 'processing', startedAt: event.now }));
    case 'ready':
      return patch(items, event.key, (i) => ({ ...i, status: 'ready' }));
    case 'failed':
      return patch(items, event.key, (i) => ({ ...i, status: 'failed', error: event.error }));
    case 'retry':
      return patch(items, event.key, (i) => ({
        key: i.key,
        fileName: i.fileName,
        status: 'queued',
      }));
    case 'dismiss':
      return items.filter((i) => i.key !== event.key);
    case 'serverState':
      return items.map((i) => {
        if (i.status !== 'processing' || i.serverId === undefined) return i;
        if (event.readyIds.includes(i.serverId)) return { ...i, status: 'ready' };
        const pending = event.pending.find((p) => p.id === i.serverId);
        if (pending?.status === 'rejected') return { ...i, status: 'rejected', error: t.rejected };
        if (i.startedAt !== undefined && event.now - i.startedAt > PROCESSING_TIMEOUT_MS) {
          return { ...i, status: 'failed', error: t.timeout };
        }
        return i;
      });
  }
}

/** Intervalo de consulta del detalle: solo mientras algún archivo espera al worker. */
export function processingInterval(
  items: readonly UploadItem[],
  pollMs: number = PROCESSING_POLL_MS,
): number | false {
  return items.some((i) => i.status === 'processing') ? pollMs : false;
}

const MB = 1024 * 1024;
const RULES = {
  media: {
    types: ['image/jpeg', 'image/png', 'image/webp'],
    label: 'JPEG, PNG o WebP',
    maxMb: 15,
  },
  document: {
    types: ['application/pdf', 'image/jpeg', 'image/png'],
    label: 'PDF, JPEG o PNG',
    maxMb: 20,
  },
} as const;

/** Mensaje en español si el archivo no cumple tipo y tamaño; `null` si es válido. */
export function validateFile(file: File, target: 'media' | 'document'): string | null {
  const rule = RULES[target];
  if (!(rule.types as readonly string[]).includes(file.type)) return t.invalidType(rule.label);
  if (file.size === 0) return t.empty;
  if (file.size > rule.maxMb * MB) return t.tooLarge(rule.maxMb);
  return null;
}
