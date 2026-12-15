import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient, ValidationError } from '@/lib/http';
import {
  moderationItemFixture,
  moderationMetricsFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { server } from '@/test/server';
import { createModerationApi } from './moderation-api';

const origin = 'http://localhost:3000';
const config = { API_BASE_PATH: '/v1', PLATFORM_API_BASE_PATH: '/plataforma/v1' };
const api = createModerationApi(createHttpClient({ config, origin }));
const ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c01';

describe('queue', () => {
  it('envía kind, state, limit y cursor, y omite los ausentes', async () => {
    const seen: URL[] = [];
    server.use(
      http.get(`${origin}/v1/moderation/queue`, ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json(moderationQueueFixture());
      }),
    );
    await api.queue({ kind: 'duplicate', state: 'closed', limit: 50, cursor: 'c1' });
    expect(seen[0]?.search).toBe('?kind=duplicate&state=closed&limit=50&cursor=c1');
    await api.queue({ state: 'pending', limit: 50 });
    expect(seen[1]?.search).toBe('?state=pending&limit=50');
  });

  it('acepta un duplicado con reason null, como declara el contrato', async () => {
    const duplicate = moderationItemFixture({
      kind: 'duplicate',
      status: 'pending',
      reason: null,
      message: null,
      createdByUserId: null,
    });
    server.use(
      http.get(`${origin}/v1/moderation/queue`, () =>
        HttpResponse.json(moderationQueueFixture([duplicate])),
      ),
    );
    await expect(api.queue({})).resolves.toEqual({ items: [duplicate], nextCursor: null });
  });

  it('rechaza un ítem sin id', async () => {
    const withoutId: Record<string, unknown> = moderationItemFixture();
    delete withoutId.id;
    server.use(
      http.get(`${origin}/v1/moderation/queue`, () =>
        HttpResponse.json(moderationQueueFixture([withoutId])),
      ),
    );
    await expect(api.queue({})).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('metrics', () => {
  it('pide /moderation/metrics', async () => {
    server.use(
      http.get(`${origin}/v1/moderation/metrics`, () =>
        HttpResponse.json(moderationMetricsFixture()),
      ),
    );
    expect((await api.metrics()).pendingDuplicates).toBe(8);
  });
});

describe('acciones', () => {
  function capture() {
    const seen: Array<{ method: string; path: string; body: string }> = [];
    server.use(
      http.all(`${origin}/v1/*`, async ({ request }) => {
        seen.push({
          method: request.method,
          path: new URL(request.url).pathname,
          body: await request.text(),
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return seen;
  }

  it.each([
    ['report', 'resolve', `/v1/moderation/reports/${ID}/resolve`],
    ['report', 'dismiss', `/v1/moderation/reports/${ID}/dismiss`],
    ['duplicate', 'confirm', `/v1/moderation/duplicates/${ID}/confirm`],
    ['duplicate', 'dismiss', `/v1/moderation/duplicates/${ID}/dismiss`],
  ] as const)('%s %s → POST %s con la nota', async (kind, decision, path) => {
    const seen = capture();
    await api.decide(kind, ID, decision, 'Verificado');
    expect(seen).toEqual([{ method: 'POST', path, body: '{"note":"Verificado"}' }]);
  });

  it('suspendProperty → POST mls-suspension con el motivo', async () => {
    const seen = capture();
    await api.suspendProperty(ID, 'Fotos falsas');
    expect(seen).toEqual([
      {
        method: 'POST',
        path: `/v1/properties/${ID}/mls-suspension`,
        body: '{"reason":"Fotos falsas"}',
      },
    ]);
  });

  it('liftSuspension → DELETE mls-suspension sin cuerpo', async () => {
    const seen = capture();
    await api.liftSuspension(ID);
    expect(seen).toEqual([
      { method: 'DELETE', path: `/v1/properties/${ID}/mls-suspension`, body: '' },
    ]);
  });
});

describe('property', () => {
  it('pide /properties/{id} y tolera un status que el front no conoce', async () => {
    server.use(
      http.get(`${origin}/v1/properties/${ID}`, () =>
        HttpResponse.json(propertyDetailFixture({ status: 'estado_nuevo' })),
      ),
    );
    await expect(api.property(ID)).resolves.toMatchObject({
      uniqueIdentifier: '50C-1557984',
      status: 'estado_nuevo',
      mlsSuspension: null,
    });
  });
});
