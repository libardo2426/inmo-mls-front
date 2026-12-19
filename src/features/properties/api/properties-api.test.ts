import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient, ValidationError } from '@/lib/http';
import { propertyDetailFixture, propertyListItemFixture } from '@/test/fixtures';
import { server } from '@/test/server';
import { createPropertiesApi } from './properties-api';

const origin = 'http://localhost:3000';
const config = { API_BASE_PATH: '/v1', PLATFORM_API_BASE_PATH: '/plataforma/v1' };
const api = createPropertiesApi(createHttpClient({ config, origin }));
const AGENCY = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';

describe('list: zona de búsqueda', () => {
  it('bbox, near y radiusM llegan a la query', async () => {
    const seen: URL[] = [];
    server.use(
      http.get(`${origin}/v1/properties`, ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await api.list({ bbox: '-75.5,6.1,-75.4,6.3' });
    await api.list({ near: '6.2,-75.5', radiusM: 2000 });
    expect(seen[0]?.searchParams.get('bbox')).toBe('-75.5,6.1,-75.4,6.3');
    expect(seen[0]?.searchParams.has('near')).toBe(false);
    expect(seen[1]?.searchParams.get('near')).toBe('6.2,-75.5');
    expect(seen[1]?.searchParams.get('radiusM')).toBe('2000');
    expect(seen.every((url) => !url.searchParams.has('vista'))).toBe(true);
  });
});

describe('list', () => {
  it('traduce los filtros a los parámetros del backend y omite los ausentes', async () => {
    const seen: URL[] = [];
    server.use(
      http.get(`${origin}/v1/properties`, ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json({ items: [propertyListItemFixture()], nextCursor: 'c2' });
      }),
    );
    const page = await api.list({
      type: 'house',
      status: 'active',
      territory: '05001',
      agency: AGENCY,
      limit: 50,
      cursor: 'c1',
    });
    expect(page.nextCursor).toBe('c2');
    const q = seen[0]?.searchParams;
    expect(q?.get('propertyType')).toBe('house');
    expect(q?.get('status')).toBe('active');
    expect(q?.get('territorialUnitCode')).toBe('05001');
    expect(q?.get('agencyId')).toBe(AGENCY);
    expect(q?.get('limit')).toBe('50');
    expect(q?.get('cursor')).toBe('c1');
    await api.list({ limit: 50 });
    for (const key of ['propertyType', 'status', 'territorialUnitCode', 'agencyId', 'cursor']) {
      expect(seen[1]?.searchParams.has(key)).toBe(false);
    }
  });

  it('manda todos los filtros con los nombres del backend y el precio en centavos', async () => {
    const seen: URL[] = [];
    server.use(
      http.get(`${origin}/v1/properties`, ({ request }) => {
        seen.push(new URL(request.url));
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await api.list({
      q: 'casa',
      operation: 'sale',
      priceMin: 100,
      priceMax: 450_000_000,
      type: 'house',
      territory: '05001',
      agency: AGENCY,
      builtAreaMin: 10,
      builtAreaMax: 20,
      landAreaMin: 30,
      landAreaMax: 40,
      bedroomsMin: 1,
      bedroomsMax: 3,
      bathroomsMin: 0,
      bathroomsMax: 2,
      sort: 'price_desc',
      cursor: 'c1',
    });
    expect(Object.fromEntries(seen[0]?.searchParams ?? [])).toEqual({
      q: 'casa',
      operation: 'sale',
      priceMin: '10000',
      priceMax: '45000000000',
      propertyType: 'house',
      territorialUnitCode: '05001',
      agencyId: AGENCY,
      builtAreaMin: '10',
      builtAreaMax: '20',
      landAreaMin: '30',
      landAreaMax: '40',
      bedroomsMin: '1',
      bedroomsMax: '3',
      bathroomsMin: '0',
      bathroomsMax: '2',
      sort: 'price_desc',
      cursor: 'c1',
    });
  });

  it('una respuesta inválida lanza ValidationError', async () => {
    server.use(http.get(`${origin}/v1/properties`, () => HttpResponse.json({ items: 'mal' })));
    await expect(api.list({})).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('get', () => {
  it('pide /properties/{id} y parsea con el esquema generado', async () => {
    const detail = propertyDetailFixture();
    server.use(http.get(`${origin}/v1/properties/${detail.id}`, () => HttpResponse.json(detail)));
    const result = await api.get(detail.id);
    expect(result.uniqueIdentifier).toBe('50C-1557984');
    expect(result.listPrices[0]?.price.amountMinor).toBe('35000000000');
  });

  it('tolera un estado nuevo del inmueble y un campo nuevo del historial', async () => {
    const detail = propertyDetailFixture({
      status: 'archived',
      history: [
        {
          field: 'nuevo_campo',
          oldValue: null,
          newValue: 'x',
          agencyId: null,
          userId: null,
          changedAt: '2026-10-22T10:00:00.000Z',
        },
      ],
    });
    server.use(http.get(`${origin}/v1/properties/${detail.id}`, () => HttpResponse.json(detail)));
    const result = await api.get(detail.id);
    expect(result.status).toBe('archived');
    expect(result.history[0]?.field).toBe('nuevo_campo');
  });
});

describe('escritura', () => {
  const ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a60';
  const MANDATE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a61';
  const DUPLICATE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a62';

  it('register envía el cuerpo y devuelve propertyId, mandateId y possibleDuplicates', async () => {
    let seen: { method: string; path: string; body: unknown } | undefined;
    server.use(
      http.post(`${origin}/v1/properties`, async ({ request }) => {
        seen = {
          method: request.method,
          path: new URL(request.url).pathname,
          body: await request.json(),
        };
        return HttpResponse.json(
          { propertyId: ID, mandateId: MANDATE, possibleDuplicates: [DUPLICATE] },
          { status: 201 },
        );
      }),
    );
    const body = { propertyType: 'apartment', address: 'Calle 1 # 2-3' } as never;
    const result = await api.register(body);
    expect(result).toEqual({ propertyId: ID, mandateId: MANDATE, possibleDuplicates: [DUPLICATE] });
    expect(seen).toEqual({ method: 'POST', path: '/v1/properties', body });
  });

  it('update usa PATCH y acepta 204', async () => {
    let seen: { method: string; body: unknown } | undefined;
    server.use(
      http.patch(`${origin}/v1/properties/${ID}`, async ({ request }) => {
        seen = { method: request.method, body: await request.json() };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await expect(api.update(ID, { description: 'Nueva' })).resolves.toBeUndefined();
    expect(seen).toEqual({ method: 'PATCH', body: { description: 'Nueva' } });
  });

  it('setListPrice envía { amountMinor } a list-prices/sale', async () => {
    let body: unknown;
    server.use(
      http.put(`${origin}/v1/properties/${ID}/list-prices/sale`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await api.setListPrice(ID, 'sale', '35000000000');
    expect(body).toEqual({ amountMinor: '35000000000' });
  });

  it('setOfferedCommission envía { kind: percentage, percentage } a offered-commissions/sale', async () => {
    let body: unknown;
    server.use(
      http.put(`${origin}/v1/properties/${ID}/offered-commissions/sale`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await api.setOfferedCommission(ID, 'sale', { kind: 'percentage', percentage: '3.5' });
    expect(body).toEqual({ kind: 'percentage', percentage: '3.5' });
  });
});

describe('ciclo de vida y encargos', () => {
  const ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a60';
  const M = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6d';
  const capture = (
    method: 'post' | 'patch',
    path: string,
    response = () => new HttpResponse(null, { status: 204 }),
  ) => {
    const seen: { method?: string; text?: string } = {};
    server.use(
      http[method](`${origin}/v1${path}`, async ({ request }) => {
        seen.method = request.method;
        seen.text = await request.text();
        return response();
      }),
    );
    return seen;
  };

  it('transition envía { operation } a la acción pedida', async () => {
    const seen = capture('post', `/properties/${ID}/cancel-reservation`);
    await expect(api.transition(ID, 'cancel-reservation', 'sale')).resolves.toBeUndefined();
    expect(seen.method).toBe('POST');
    expect(JSON.parse(seen.text ?? '')).toEqual({ operation: 'sale' });
  });

  it('close envía el cuerpo completo', async () => {
    const seen = capture('post', `/properties/${ID}/close`);
    const body = {
      operation: 'sale' as const,
      priceMinor: '35000000000',
      closedOn: '2026-12-01',
      collaboratorAgencyId: AGENCY,
    };
    await api.close(ID, body);
    expect(JSON.parse(seen.text ?? '')).toEqual(body);
  });

  it('linkMandate devuelve { mandateId } y rechaza una respuesta vacía', async () => {
    capture('post', `/properties/${ID}/mandates`, () =>
      HttpResponse.json({ mandateId: M }, { status: 201 }),
    );
    const body = {
      operation: 'sale' as const,
      type: 'exclusive' as const,
      startDate: '2026-12-01',
      endDate: '2027-04-01',
    };
    await expect(api.linkMandate(ID, body)).resolves.toEqual({ mandateId: M });
    capture('post', `/properties/${ID}/mandates`, () => HttpResponse.json({}, { status: 201 }));
    await expect(api.linkMandate(ID, body)).rejects.toBeInstanceOf(ValidationError);
  });

  it('extendMandate envía { endDate }', async () => {
    const seen = capture('post', `/mandates/${M}/extend`);
    await api.extendMandate(M, '2027-06-01');
    expect(JSON.parse(seen.text ?? '')).toEqual({ endDate: '2027-06-01' });
  });

  it('terminateMandate no envía cuerpo', async () => {
    const seen = capture('post', `/mandates/${M}/terminate`);
    await api.terminateMandate(M);
    expect(seen.method).toBe('POST');
    expect(seen.text).toBe('');
  });

  it('updatePrivateTerms hace PATCH con el cuerpo dado', async () => {
    const seen = capture('patch', `/mandates/${M}/private-terms`);
    await api.updatePrivateTerms(M, { netPriceMinor: null });
    expect(seen.method).toBe('PATCH');
    expect(JSON.parse(seen.text ?? '')).toEqual({ netPriceMinor: null });
  });
});
