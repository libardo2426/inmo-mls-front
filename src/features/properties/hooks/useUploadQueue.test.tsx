import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';
import {
  meFixture,
  pendingMediaFixture,
  propertyDetailFixture,
  readyPhotoFixture,
  uploadTicketFixture,
} from '@/test/fixtures';
import { validConfig } from '@/test/mount';
import { server } from '@/test/server';
import { useUploadQueue } from './useUploadQueue';

const origin = 'http://localhost:3000';
const config = loadConfig({ __APP_CONFIG__: validConfig });
const client = createHttpClient({ config, origin });
const PROPERTY = propertyDetailFixture().id;
const MEDIA = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70';
const S3 = 'https://s3.test/bucket/key';
const t = es.properties.uploads;

const photo = (name = 'a.jpg') => new File([new Uint8Array(10)], name, { type: 'image/jpeg' });
const detailWith = (media: Record<string, unknown>) =>
  HttpResponse.json(
    propertyDetailFixture({
      media: {
        photos: [],
        floorPlans: [],
        links: [],
        photoRequirement: { min: 6, current: 0, met: false },
        pending: [],
        ...media,
      },
    }),
  );

function render(
  target: Parameters<typeof useUploadQueue>[1] = { kind: 'media', mediaKind: 'photo' },
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Providers config={config} queryClient={createQueryClient()} http={client}>
      <PermissionsProvider me={meFixture()}>{children}</PermissionsProvider>
    </Providers>
  );
  return renderHook(() => useUploadQueue(PROPERTY, target, { pollMs: 40 }), { wrapper });
}

describe('useUploadQueue', () => {
  it('sube, completa y queda processing hasta que el detalle trae la foto', async () => {
    let detailCalls = 0;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () =>
        HttpResponse.json(uploadTicketFixture({ id: MEDIA, uploadUrl: S3 }), { status: 201 }),
      ),
      http.put(S3, () => new HttpResponse(null, { status: 200 })),
      http.post(`${origin}/v1/media/${MEDIA}/complete`, () =>
        HttpResponse.json({ status: 'processing' }),
      ),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => {
        detailCalls += 1;
        if (detailCalls < 4) {
          return detailWith({
            pending: detailCalls > 1 ? [pendingMediaFixture({ id: MEDIA })] : [],
          });
        }
        return detailWith({ photos: [readyPhotoFixture({ id: MEDIA })] });
      }),
    );
    const { result } = render();
    act(() => result.current.add([photo()]));
    await waitFor(() => expect(result.current.items[0]?.status).toBe('processing'));
    await waitFor(() => expect(result.current.items[0]?.status).toBe('ready'));
    expect(result.current.items[0]?.serverId).toBe(MEDIA);
  });

  it('una foto rejected por el worker queda rejected', async () => {
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () =>
        HttpResponse.json(uploadTicketFixture({ id: MEDIA, uploadUrl: S3 }), { status: 201 }),
      ),
      http.put(S3, () => new HttpResponse(null, { status: 200 })),
      http.post(`${origin}/v1/media/${MEDIA}/complete`, () =>
        HttpResponse.json({ status: 'processing' }),
      ),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () =>
        detailWith({ pending: [pendingMediaFixture({ id: MEDIA, status: 'rejected' })] }),
      ),
    );
    const { result } = render();
    act(() => result.current.add([photo()]));
    await waitFor(() => expect(result.current.items[0]?.status).toBe('rejected'));
    expect(result.current.items[0]?.error).toBe(t.rejected);
  });

  it('un PUT 403 queda failed con el texto de URL vencida y retry pide otro ticket', async () => {
    let tickets = 0;
    let puts = 0;
    const deletes: string[] = [];
    server.use(
      http.delete(`${origin}/v1/media/:id`, ({ params }) => {
        deletes.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () => {
        tickets += 1;
        return HttpResponse.json(uploadTicketFixture({ id: MEDIA, uploadUrl: S3 }), {
          status: 201,
        });
      }),
      http.put(S3, () => {
        puts += 1;
        return new HttpResponse(null, { status: puts === 1 ? 403 : 200 });
      }),
      http.post(`${origin}/v1/media/${MEDIA}/complete`, () => HttpResponse.json({})),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () =>
        detailWith({ photos: [readyPhotoFixture({ id: MEDIA })] }),
      ),
    );
    const { result } = render();
    act(() => result.current.add([photo()]));
    await waitFor(() => expect(result.current.items[0]?.status).toBe('failed'));
    expect(result.current.items[0]?.error).toBe(t.expired);
    expect(tickets).toBe(1);
    act(() => result.current.retry(result.current.items[0]?.key ?? ''));
    await waitFor(() => expect(result.current.items[0]?.status).toBe('ready'));
    expect(tickets).toBe(2);
    expect(deletes).toEqual([MEDIA]);
  });

  it('un archivo inválido queda sin reintento: no pide ticket al reintentar', async () => {
    let tickets = 0;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () => {
        tickets += 1;
        return HttpResponse.json(uploadTicketFixture(), { status: 201 });
      }),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => detailWith({})),
    );
    const { result } = render();
    act(() => result.current.add([new File(['x'], 'a.gif', { type: 'image/gif' })]));
    expect(result.current.items[0]?.invalid).toBe(true);
    act(() => result.current.retry(result.current.items[0]?.key ?? ''));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(tickets).toBe(0);
    expect(result.current.items[0]?.status).toBe('failed');
  });

  it('no lanza más de 3 PUT a la vez con 5 archivos', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    let n = 0;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () => {
        n += 1;
        return HttpResponse.json(
          uploadTicketFixture({ id: `0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a${70 + n}`, uploadUrl: S3 }),
          { status: 201 },
        );
      }),
      http.put(S3, async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 60));
        inFlight -= 1;
        return new HttpResponse(null, { status: 200 });
      }),
      http.post(`${origin}/v1/media/:id/complete`, () => HttpResponse.json({})),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => detailWith({})),
    );
    const { result } = render();
    act(() => result.current.add(Array.from({ length: 5 }, (_, i) => photo(`f${i}.jpg`))));
    await waitFor(() =>
      expect(result.current.items.every((i) => i.status === 'processing')).toBe(true),
    );
    expect(maxInFlight).toBe(3);
  });

  it('un archivo inválido entra como failed sin pedir ticket', async () => {
    let tickets = 0;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () => {
        tickets += 1;
        return HttpResponse.json(uploadTicketFixture(), { status: 201 });
      }),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => detailWith({})),
    );
    const { result } = render();
    act(() => result.current.add([new File(['x'], 'a.gif', { type: 'image/gif' })]));
    expect(result.current.items[0]).toMatchObject({
      status: 'failed',
      error: t.invalidType('JPEG, PNG o WebP'),
    });
    expect(tickets).toBe(0);
  });

  it('documentos: envía tipo y visibilidad en el ticket y queda ready tras completar', async () => {
    let body: unknown;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/documents/uploads`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(uploadTicketFixture({ id: MEDIA, uploadUrl: S3 }), {
          status: 201,
        });
      }),
      http.put(S3, () => new HttpResponse(null, { status: 200 })),
      http.post(
        `${origin}/v1/documents/${MEDIA}/complete`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => detailWith({})),
    );
    const { result } = render({
      kind: 'document',
      meta: { kind: 'deed', visibility: 'property_agencies' },
    });
    act(() =>
      result.current.add([new File([new Uint8Array(10)], 'e.pdf', { type: 'application/pdf' })]),
    );
    await waitFor(() => expect(result.current.items[0]?.status).toBe('ready'));
    expect(body).toEqual({
      kind: 'deed',
      visibility: 'property_agencies',
      fileName: 'e.pdf',
      contentType: 'application/pdf',
      size: 10,
    });
  });

  it('sin archivos locales sigue consultando mientras el servidor tenga fotos en processing, y se apaga al terminar', async () => {
    let detailCalls = 0;
    server.use(
      http.get(`${origin}/v1/properties/${PROPERTY}`, () => {
        detailCalls += 1;
        return detailCalls < 3
          ? detailWith({ pending: [pendingMediaFixture({ id: MEDIA })] })
          : detailWith({ photos: [readyPhotoFixture({ id: MEDIA })] });
      }),
    );
    render();
    await waitFor(() => expect(detailCalls).toBeGreaterThanOrEqual(3));
    const settled = detailCalls;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(detailCalls).toBe(settled);
  });
});
