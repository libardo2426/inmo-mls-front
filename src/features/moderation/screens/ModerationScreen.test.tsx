import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, moderationItemFixture, moderationQueueFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const READER = meWithPermissions({ 'moderation.read': 'network' });
const text = es.moderation.list;

function setup(
  respond: (url: URL) => Response = () => HttpResponse.json(moderationQueueFixture()),
  path = '/moderacion',
  me = READER,
) {
  const requests: URL[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/moderation/queue', ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return respond(url);
    }),
  );
  return { requests, ...mountApp(path) };
}

describe('cola de moderación', () => {
  it('sin moderation.read muestra «sin permiso» y no pide la cola', async () => {
    const { requests } = setup(
      undefined,
      '/moderacion',
      meWithPermissions({ 'agency.list': 'network' }),
    );
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('lista reportes y duplicados con tipo, motivo, mensaje, estado y fecha', async () => {
    setup(() =>
      HttpResponse.json(
        moderationQueueFixture([
          moderationItemFixture(),
          moderationItemFixture({
            kind: 'duplicate',
            id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c02',
            status: 'pending',
            reason: null,
            message: null,
            createdAt: '2026-11-05T15:00:00.000Z',
          }),
        ]),
      ),
    );
    const table = within(await screen.findByRole('table', { name: text.caption }));
    const report = within(await table.findByRole('row', { name: /Datos incorrectos/ }));
    expect(report.getByText('Reporte')).toBeInTheDocument();
    expect(report.getByText('El área publicada no corresponde')).toBeInTheDocument();
    expect(report.getByText('Abierto')).toBeInTheDocument();
    expect(report.getByText('03/11/2026')).toBeInTheDocument();
    const duplicate = within(table.getByRole('row', { name: /Posible duplicado/ }));
    expect(duplicate.getByText('Pendiente')).toBeInTheDocument();
    expect(duplicate.getByText('05/11/2026')).toBeInTheDocument();
  });

  it('un mensaje largo se recorta en la celda y conserva el texto completo en title', async () => {
    const message = 'muy largo '.repeat(80).trim();
    setup(() => HttpResponse.json(moderationQueueFixture([moderationItemFixture({ message })])));
    const cell = await screen.findByTitle(message);
    expect(cell).toHaveClass('truncate');
  });

  it('por defecto pide state=pending sin kind', async () => {
    const { requests } = setup();
    await screen.findByText('Datos incorrectos');
    expect(requests[0]?.search).toBe('?state=pending&limit=50');
  });

  it('cambiar a «Cerradas» actualiza la URL y vuelve a pedir', async () => {
    const { requests, history } = setup();
    await userEvent.click(await screen.findByRole('tab', { name: text.states.closed }));
    await vi.waitFor(() => expect(history.location.search).toContain('state=closed'));
    await vi.waitFor(() => expect(requests.at(-1)?.searchParams.get('state')).toBe('closed'));
  });

  it('cambiar el tipo actualiza la URL y vuelve a pedir', async () => {
    const { requests, history } = setup();
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: text.kindLabel }),
      'duplicate',
    );
    await vi.waitFor(() => expect(history.location.search).toContain('kind=duplicate'));
    await vi.waitFor(() => expect(requests.at(-1)?.searchParams.get('kind')).toBe('duplicate'));
  });

  it('?kind=raro&state=raro no llega al backend', async () => {
    const { requests } = setup(undefined, '/moderacion?kind=raro&state=raro');
    await screen.findByText('Datos incorrectos');
    expect(requests.map((url) => url.search)).toEqual(['?state=pending&limit=50']);
  });

  it('«Cargar más» pide con el cursor y agrega filas', async () => {
    setup((url) =>
      HttpResponse.json(
        url.searchParams.get('cursor') === 'c2'
          ? moderationQueueFixture([
              moderationItemFixture({
                id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c03',
                reason: 'already_sold',
              }),
            ])
          : moderationQueueFixture([moderationItemFixture()], 'c2'),
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Cargar más/ }));
    expect(await screen.findByText('Ya se vendió')).toBeInTheDocument();
    expect(screen.getByText('Datos incorrectos')).toBeInTheDocument();
  });

  it('una página vacía con cursor no deja «Cargar más» activo', async () => {
    setup((url) =>
      HttpResponse.json(
        url.searchParams.get('cursor') === 'c2'
          ? moderationQueueFixture([], 'c3')
          : moderationQueueFixture([moderationItemFixture()], 'c2'),
      ),
    );
    await userEvent.click(await screen.findByRole('button', { name: /Cargar más/ }));
    await vi.waitFor(() =>
      expect(screen.queryByRole('button', { name: /Cargar más/ })).not.toBeInTheDocument(),
    );
  });

  it('cola vacía', async () => {
    setup(() => HttpResponse.json(moderationQueueFixture([])));
    expect(await screen.findByText(text.empty.pending)).toBeInTheDocument();
  });

  it('mientras carga muestra la tabla en esqueleto y no el estado vacío', async () => {
    server.use(
      http.get('*/v1/me', () => HttpResponse.json(READER)),
      http.get('*/v1/moderation/queue', () => new Promise<Response>(() => undefined)),
    );
    mountApp('/moderacion');
    expect(await screen.findByRole('table', { name: text.caption })).toBeInTheDocument();
    expect(screen.queryByText(text.empty.pending)).not.toBeInTheDocument();
  });

  it('error con reintentar', async () => {
    setup(() =>
      HttpResponse.json({ title: 'x', status: 400, code: 'bad_request' }, { status: 400 }),
    );
    expect(await screen.findByRole('button', { name: es.states.retry })).toBeInTheDocument();
  });

  it('los casos cerrados se ven con su estado en «Cerradas»', async () => {
    setup(
      () =>
        HttpResponse.json(moderationQueueFixture([moderationItemFixture({ status: 'dismissed' })])),
      '/moderacion?state=closed',
    );
    expect(await screen.findByText('Descartado')).toBeInTheDocument();
  });
});
