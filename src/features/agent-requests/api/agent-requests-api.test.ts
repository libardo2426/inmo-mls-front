import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient, ValidationError } from '@/lib/http';
import { agentRequestFixture, agentRequestPageFixture } from '@/test/fixtures';
import { server } from '@/test/server';
import { createAgentRequestsApi } from './agent-requests-api';

const origin = 'http://localhost:3000';
const config = { API_BASE_PATH: '/v1', PLATFORM_API_BASE_PATH: '/plataforma/v1' };
const api = createAgentRequestsApi(createHttpClient({ config, origin }));
const ID = agentRequestFixture().id;
const PROPERTY = agentRequestFixture().propertyId;

describe('list', () => {
  it('pide recibidas con el estado y parsea la página', async () => {
    let url: URL | undefined;
    server.use(
      http.get(`${origin}/v1/agent-requests/received`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json(agentRequestPageFixture([agentRequestFixture()], 'c2'));
      }),
    );
    const page = await api.list('received', { status: 'new', cursor: 'c1', limit: 20 });
    expect(page.nextCursor).toBe('c2');
    expect(url?.searchParams.get('status')).toBe('new');
    expect(url?.searchParams.get('cursor')).toBe('c1');
    expect(url?.searchParams.get('limit')).toBe('20');
  });

  it('enviadas sin estado no manda status', async () => {
    let url: URL | undefined;
    server.use(
      http.get(`${origin}/v1/agent-requests/sent`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json(agentRequestPageFixture());
      }),
    );
    await api.list('sent');
    expect(url?.searchParams.has('status')).toBe(false);
  });

  it('rechaza una respuesta que no cumple el contrato', async () => {
    server.use(
      http.get(`${origin}/v1/agent-requests/sent`, () =>
        HttpResponse.json({ items: [{ id: 'x' }], nextCursor: null }),
      ),
    );
    await expect(api.list('sent')).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('mutaciones', () => {
  it('create envía el cuerpo tal cual', async () => {
    let body: unknown;
    server.use(
      http.post(`${origin}/v1/agent-requests`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(agentRequestFixture(), { status: 201 });
      }),
    );
    const input = { propertyId: PROPERTY, kind: 'information' as const, message: 'Hola' };
    await api.create(input);
    expect(body).toEqual(input);
  });

  it('answer envía { response } al id', async () => {
    let body: unknown;
    server.use(
      http.post(`${origin}/v1/agent-requests/${ID}/answer`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(agentRequestFixture({ status: 'answered' }));
      }),
    );
    const result = await api.answer(ID, 'Sí');
    expect(body).toEqual({ response: 'Sí' });
    expect(result.status).toBe('answered');
  });

  it('close hace POST sin cuerpo', async () => {
    let text: string | undefined;
    server.use(
      http.post(`${origin}/v1/agent-requests/${ID}/close`, async ({ request }) => {
        text = await request.text();
        return HttpResponse.json(agentRequestFixture({ status: 'closed' }));
      }),
    );
    await api.close(ID);
    expect(text).toBe('');
  });
});
