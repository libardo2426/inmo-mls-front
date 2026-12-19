import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient, NetworkError } from '@/lib/http';
import { uploadTicketFixture } from '@/test/fixtures';
import { server } from '@/test/server';
import { createUploadsApi, UploadError } from './uploads-api';

const origin = 'http://localhost:3000';
const config = { API_BASE_PATH: '/v1', PLATFORM_API_BASE_PATH: '/plataforma/v1' };
const api = createUploadsApi(createHttpClient({ config, origin }));
const PROPERTY = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a60';
const MEDIA = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70';
const noContent = () => new HttpResponse(null, { status: 204 });

describe('uploadToPresignedUrl', () => {
  it('envía PUT sin credenciales y con solo content-type', async () => {
    const seen: { method: string; headers: string[]; credentials: string } = {
      method: '',
      headers: [],
      credentials: '',
    };
    const fetchSpy: typeof fetch = (input, init) => {
      seen.method = init?.method ?? '';
      seen.headers = Object.keys(init?.headers ?? {});
      seen.credentials = init?.credentials ?? '';
      expect(String(input)).toBe('https://s3.test/bucket/key?sig=1');
      return Promise.resolve(new Response(null, { status: 200 }));
    };
    const direct = createUploadsApi(createHttpClient({ config, origin }), fetchSpy);
    await direct.uploadToPresignedUrl(
      uploadTicketFixture({ uploadUrl: 'https://s3.test/bucket/key?sig=1' }),
      new Blob(['x'], { type: 'image/jpeg' }),
    );
    expect(seen).toEqual({ method: 'PUT', headers: ['content-type'], credentials: 'omit' });
  });

  it('con 403 lanza UploadError expired', async () => {
    server.use(
      http.put('https://s3.test/bucket/key', () => new HttpResponse(null, { status: 403 })),
    );
    const call = api.uploadToPresignedUrl(
      uploadTicketFixture({ uploadUrl: 'https://s3.test/bucket/key' }),
      new Blob(['x']),
    );
    await expect(call).rejects.toMatchObject({ name: 'UploadError', kind: 'expired' });
    await expect(call).rejects.toBeInstanceOf(UploadError);
  });

  it('con otro error HTTP lanza UploadError failed y sin red lanza NetworkError', async () => {
    server.use(
      http.put('https://s3.test/bucket/key', () => new HttpResponse(null, { status: 500 })),
    );
    const ticket = uploadTicketFixture({ uploadUrl: 'https://s3.test/bucket/key' });
    await expect(api.uploadToPresignedUrl(ticket, new Blob(['x']))).rejects.toMatchObject({
      kind: 'failed',
    });
    const offline = createUploadsApi(createHttpClient({ config, origin }), () =>
      Promise.reject(new TypeError('Failed to fetch')),
    );
    await expect(offline.uploadToPresignedUrl(ticket, new Blob(['x']))).rejects.toBeInstanceOf(
      NetworkError,
    );
  });
});

describe('endpoints', () => {
  it('requestMediaUpload valida el ticket con el esquema generado', async () => {
    let body: unknown;
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(uploadTicketFixture({ id: MEDIA }), { status: 201 });
      }),
    );
    const ticket = await api.requestMediaUpload(PROPERTY, {
      kind: 'photo',
      contentType: 'image/jpeg',
      size: 1234,
    });
    expect(ticket.id).toBe(MEDIA);
    expect(body).toEqual({ kind: 'photo', contentType: 'image/jpeg', size: 1234 });
    server.use(
      http.post(`${origin}/v1/properties/${PROPERTY}/media/uploads`, () =>
        HttpResponse.json({ id: 'no-uuid' }, { status: 201 }),
      ),
    );
    await expect(
      api.requestMediaUpload(PROPERTY, { kind: 'photo', contentType: 'image/png', size: 1 }),
    ).rejects.toMatchObject({ name: 'ValidationError' });
  });

  it('completeMedia acepta el 200 con cuerpo { status } sin esquema', async () => {
    server.use(
      http.post(`${origin}/v1/media/${MEDIA}/complete`, () =>
        HttpResponse.json({ status: 'processing' }),
      ),
    );
    await expect(api.completeMedia(MEDIA)).resolves.toBeUndefined();
  });

  it('reorderMedia envía { kind, mediaIds } con PUT a media/order', async () => {
    let seen: { method: string; body: unknown } | undefined;
    server.use(
      http.put(`${origin}/v1/properties/${PROPERTY}/media/order`, async ({ request }) => {
        seen = { method: request.method, body: await request.json() };
        return noContent();
      }),
    );
    await api.reorderMedia(PROPERTY, 'photo', [MEDIA]);
    expect(seen).toEqual({ method: 'PUT', body: { kind: 'photo', mediaIds: [MEDIA] } });
  });

  it('deleteDocument usa DELETE /v1/documents/{id}', async () => {
    let method = '';
    server.use(
      http.delete(`${origin}/v1/documents/${MEDIA}`, ({ request }) => {
        method = request.method;
        return noContent();
      }),
    );
    await api.deleteDocument(MEDIA);
    expect(method).toBe('DELETE');
  });
});
