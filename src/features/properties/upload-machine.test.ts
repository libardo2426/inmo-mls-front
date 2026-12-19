import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  PROCESSING_TIMEOUT_MS,
  processingInterval,
  uploadReducer,
  validateFile,
  type UploadItem,
} from './upload-machine';

const t = es.properties.uploads;
const item = (overrides: Partial<UploadItem> = {}): UploadItem => ({
  key: 'k1',
  fileName: 'a.jpg',
  status: 'processing',
  serverId: 'srv-1',
  startedAt: 1000,
  ...overrides,
});
const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });

describe('uploadReducer', () => {
  it('recorre el camino feliz hasta processing y registra cuándo empezó', () => {
    let items = uploadReducer([], { type: 'add', key: 'k1', fileName: 'a.jpg' });
    expect(items[0]?.status).toBe('queued');
    items = uploadReducer(items, { type: 'start', key: 'k1' });
    expect(items[0]?.status).toBe('uploading');
    items = uploadReducer(items, { type: 'ticket', key: 'k1', serverId: 'srv-1' });
    items = uploadReducer(items, { type: 'uploaded', key: 'k1' });
    expect(items[0]?.status).toBe('completing');
    items = uploadReducer(items, { type: 'completed', key: 'k1', now: 5000 });
    expect(items[0]).toMatchObject({ status: 'processing', serverId: 'srv-1', startedAt: 5000 });
  });

  it('processing pasa a ready cuando el id aparece en las listas procesadas', () => {
    const items = uploadReducer([item()], {
      type: 'serverState',
      pending: [],
      readyIds: ['srv-1'],
      now: 2000,
    });
    expect(items[0]?.status).toBe('ready');
  });

  it('processing pasa a rejected con pending.status rejected', () => {
    const items = uploadReducer([item()], {
      type: 'serverState',
      pending: [{ id: 'srv-1', status: 'rejected' }],
      readyIds: [],
      now: 2000,
    });
    expect(items[0]).toMatchObject({ status: 'rejected', error: t.rejected });
  });

  it('processing pasa a failed a los 120 s', () => {
    const state = {
      type: 'serverState',
      pending: [{ id: 'srv-1', status: 'processing' }],
      readyIds: [],
    } as const;
    const early = uploadReducer([item()], { ...state, now: 1000 + PROCESSING_TIMEOUT_MS });
    expect(early[0]?.status).toBe('processing');
    const late = uploadReducer([item()], { ...state, now: 1000 + PROCESSING_TIMEOUT_MS + 1 });
    expect(late[0]).toMatchObject({ status: 'failed', error: t.timeout });
  });

  it('no toca los items que no están en processing', () => {
    const uploading = item({ status: 'uploading' });
    const items = uploadReducer([uploading], {
      type: 'serverState',
      pending: [],
      readyIds: ['srv-1'],
      now: 2000,
    });
    expect(items[0]?.status).toBe('uploading');
  });

  it('retry vuelve a queued y borra serverId, error y startedAt', () => {
    const failed = item({ status: 'failed', error: 'x' });
    const [next] = uploadReducer([failed], { type: 'retry', key: 'k1' });
    expect(next).toEqual({ key: 'k1', fileName: 'a.jpg', status: 'queued' });
  });

  it('failed guarda el mensaje y dismiss quita el item', () => {
    let items = uploadReducer([item({ status: 'uploading' })], {
      type: 'failed',
      key: 'k1',
      error: 'boom',
    });
    expect(items[0]).toMatchObject({ status: 'failed', error: 'boom' });
    items = uploadReducer(items, { type: 'dismiss', key: 'k1' });
    expect(items).toEqual([]);
  });

  it('add con error entra directamente como failed (archivo inválido, sin ticket)', () => {
    const items = uploadReducer([], { type: 'add', key: 'k2', fileName: 'x.gif', error: 'no' });
    expect(items[0]).toMatchObject({ status: 'failed', error: 'no' });
  });
});

describe('processingInterval', () => {
  it('consulta cada 2,5 s solo mientras hay items en processing', () => {
    expect(processingInterval([item()])).toBe(2500);
    expect(processingInterval([item({ status: 'ready' }), item({ status: 'rejected' })])).toBe(
      false,
    );
    expect(processingInterval([])).toBe(false);
  });
});

describe('validateFile', () => {
  it('rechaza image/gif en fotos', () => {
    expect(validateFile(file('a.gif', 'image/gif'), 'media')).toBe(
      t.invalidType('JPEG, PNG o WebP'),
    );
  });

  it('rechaza 15 MB + 1 byte en fotos y acepta 15 MB exactos', () => {
    const MB = 1024 * 1024;
    expect(validateFile(file('a.jpg', 'image/jpeg', 15 * MB + 1), 'media')).toBe(t.tooLarge(15));
    expect(validateFile(file('a.jpg', 'image/jpeg', 15 * MB), 'media')).toBeNull();
  });

  it('documentos: acepta PDF y rechaza webp y más de 20 MB', () => {
    const MB = 1024 * 1024;
    expect(validateFile(file('a.pdf', 'application/pdf'), 'document')).toBeNull();
    expect(validateFile(file('a.webp', 'image/webp'), 'document')).toBe(
      t.invalidType('PDF, JPEG o PNG'),
    );
    expect(validateFile(file('a.pdf', 'application/pdf', 20 * MB + 1), 'document')).toBe(
      t.tooLarge(20),
    );
  });

  it('rechaza archivos vacíos', () => {
    expect(validateFile(file('a.jpg', 'image/jpeg', 0), 'media')).toBe(t.empty);
  });
});
