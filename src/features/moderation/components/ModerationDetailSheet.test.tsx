import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  meWithPermissions,
  moderationItemFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const A = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b01';
const B = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b02';
const text = es.moderation.detail;
const report = moderationItemFixture();
const duplicate = moderationItemFixture({
  kind: 'duplicate',
  status: 'pending',
  reason: null,
  message: null,
  propertyIds: [A, B],
});

function setup(
  item: object,
  properties: Record<string, () => Response> = {
    [A]: () => HttpResponse.json(propertyDetailFixture()),
  },
) {
  server.use(
    http.get('*/v1/me', () =>
      HttpResponse.json(meWithPermissions({ 'moderation.read': 'network' })),
    ),
    http.get('*/v1/moderation/queue', () => HttpResponse.json(moderationQueueFixture([item]))),
    http.get('*/v1/properties/:id', ({ params }) => {
      const respond = properties[String(params.id)];
      return respond ? respond() : new HttpResponse(null, { status: 599 });
    }),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  mountApp('/moderacion');
}

async function open(name: string = es.moderation.kinds.report) {
  await userEvent.click(await screen.findByRole('button', { name }));
  return within(await screen.findByRole('dialog', { name: text.title }));
}

const notFound = () =>
  HttpResponse.json(
    { title: 'x', status: 404, code: 'property_not_found' },
    { status: 404, headers: { 'content-type': 'application/problem+json' } },
  );

describe('panel de un caso de moderación', () => {
  it('un reporte muestra motivo, mensaje, autor y la ficha del inmueble', async () => {
    setup(report);
    const panel = await open();
    expect(panel.getByText('Datos incorrectos')).toBeInTheDocument();
    expect(panel.getByText('El área publicada no corresponde')).toBeInTheDocument();
    expect(panel.getByText('0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a71')).toBeInTheDocument();
    expect(await panel.findByText('50C-1557984')).toBeInTheDocument();
    expect(panel.getByText('Calle 1 # 2-3')).toBeInTheDocument();
    expect(panel.getByRole('link', { name: text.openProperty })).toHaveAttribute(
      'href',
      `/inmuebles/${A}`,
    );
  });

  it('el mensaje largo se ve completo en el panel', async () => {
    const message = 'muy largo '.repeat(80).trim();
    setup(moderationItemFixture({ message }));
    const panel = await open();
    expect(panel.getByText(message)).not.toHaveClass('truncate');
  });

  it('un duplicado muestra las dos fichas', async () => {
    setup(duplicate, {
      [A]: () => HttpResponse.json(propertyDetailFixture()),
      [B]: () => HttpResponse.json(propertyDetailFixture({ id: B, uniqueIdentifier: '50C-9' })),
    });
    const panel = await open(es.moderation.kinds.duplicate);
    expect(await panel.findByText('50C-1557984')).toBeInTheDocument();
    expect(await panel.findByText('50C-9')).toBeInTheDocument();
  });

  it('si una ficha ya no existe lo dice, y la otra se sigue viendo', async () => {
    setup(duplicate, {
      [A]: () => HttpResponse.json(propertyDetailFixture()),
      [B]: notFound,
    });
    const panel = await open(es.moderation.kinds.duplicate);
    expect(await panel.findByText('50C-1557984')).toBeInTheDocument();
    expect(await panel.findByText(text.propertyUnavailable)).toBeInTheDocument();
  });

  it('una ficha suspendida por el MLS muestra desde cuándo y por qué', async () => {
    setup(report, {
      [A]: () =>
        HttpResponse.json(
          propertyDetailFixture({
            status: 'suspended',
            mlsSuspension: { since: '2026-11-04T15:00:00.000Z', reason: 'Fotos falsas' },
          }),
        ),
    });
    const panel = await open();
    expect(await panel.findByText(text.suspendedSince('04/11/2026'))).toBeInTheDocument();
    expect(panel.getByText('Fotos falsas')).toBeInTheDocument();
  });

  it('muestra carga mientras llega la ficha', async () => {
    setup(report);
    server.use(http.get('*/v1/properties/:id', () => new Promise<Response>(() => undefined)));
    const panel = await open();
    expect(panel.getByRole('status', { name: es.states.loading })).toBeInTheDocument();
  });

  it('si la ficha falla ofrece reintentar y se recupera', async () => {
    let calls = 0;
    setup(report, {
      [A]: () =>
        ++calls === 1
          ? HttpResponse.json({ title: 'x', status: 400, code: 'bad_request' }, { status: 400 })
          : HttpResponse.json(propertyDetailFixture()),
    });
    const panel = await open();
    await userEvent.click(await panel.findByRole('button', { name: es.states.retry }));
    expect(await panel.findByText('50C-1557984')).toBeInTheDocument();
  });

  it('Escape cierra el panel y devuelve el foco a la fila', async () => {
    setup(report);
    await open();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: es.moderation.kinds.report })).toHaveFocus();
  });
});
