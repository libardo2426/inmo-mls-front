import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { navigation, visibleNavigation } from '@/config/navigation';
import { es } from '@/lib/i18n/es';
import {
  agentRequestFixture,
  agentRequestPageFixture,
  brokerMeFixture,
  meWithPermissions,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.agentRequests;
const PERMS = {
  'agent_request.create': 'own',
  'agent_request.read_sent': 'agency',
  'agent_request.close_sent': 'agency',
  'agent_request.read_received': 'agency',
  'agent_request.handle_received': 'agency',
} as const;
const BROKER = brokerMeFixture({ permissions: PERMS });

function setup(me = BROKER, pages: { received?: () => Response; sent?: () => Response } = {}) {
  const urls: URL[] = [];
  const page = () => HttpResponse.json(agentRequestPageFixture());
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/agent-requests/received', ({ request }) => {
      urls.push(new URL(request.url));
      return (pages.received ?? page)();
    }),
    http.get('*/v1/agent-requests/sent', ({ request }) => {
      urls.push(new URL(request.url));
      return (pages.sent ?? page)();
    }),
  );
  return urls;
}
const heading = () =>
  screen.findByRole('heading', { level: 1, name: t.title }, { timeout: 20_000 });

describe('pantalla de solicitudes', () => {
  it('Recibidas abre filtrada en Nuevas y muestra la fila con enlace a la ficha', async () => {
    const urls = setup(BROKER, {
      received: () =>
        HttpResponse.json(
          agentRequestPageFixture([
            agentRequestFixture({ kind: 'visit', proposedVisitAt: '2027-03-10T15:00:00.000Z' }),
          ]),
        ),
    });
    mountApp('/solicitudes');
    await heading();
    const link = await screen.findByRole('link', { name: '50C-1557984' });
    expect(link).toHaveAttribute('href', `/inmuebles/${agentRequestFixture().propertyId}`);
    expect(urls[0]?.searchParams.get('status')).toBe('new');
    expect(screen.getByText('¿Sigue disponible?')).toBeInTheDocument();
    expect(screen.getByText(/2027/)).toBeInTheDocument();
  }, 30_000);

  it('vacío en Nuevas', async () => {
    setup(BROKER, { received: () => HttpResponse.json(agentRequestPageFixture([])) });
    mountApp('/solicitudes');
    await heading();
    expect(await screen.findByText(t.empty.new)).toBeVisible();
  }, 30_000);

  it('un error ofrece reintentar', async () => {
    setup(BROKER, { received: () => new HttpResponse(null, { status: 500 }) });
    mountApp('/solicitudes');
    await heading();
    expect(
      await screen.findByRole('button', { name: es.states.retry }, { timeout: 20_000 }),
    ).toBeVisible();
  }, 40_000);

  it('cambiar de pestaña escribe bandeja y borra el cursor', async () => {
    const urls = setup();
    const { history } = mountApp('/solicitudes?cursor=abc');
    await heading();
    await userEvent.click(screen.getByRole('tab', { name: t.tabs.sent }));
    await waitFor(() => expect(history.location.search).toContain('bandeja=enviadas'));
    expect(history.location.search).not.toContain('cursor');
    await waitFor(() => expect(urls.some((u) => u.pathname.endsWith('/sent'))).toBe(true));
  }, 30_000);

  it('cambiar el estado escribe estado y borra el cursor', async () => {
    const { history } = (setup(), mountApp('/solicitudes?cursor=abc'));
    await heading();
    await userEvent.selectOptions(screen.getByLabelText(t.filters.status), 'answered');
    await waitFor(() => expect(history.location.search).toContain('estado=answered'));
    expect(history.location.search).not.toContain('cursor');
  }, 30_000);

  it('Siguiente escribe el cursor', async () => {
    setup(BROKER, {
      received: () => HttpResponse.json(agentRequestPageFixture([agentRequestFixture()], 'c2')),
    });
    const { history } = mountApp('/solicitudes');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: es.properties.search.next }));
    await waitFor(() => expect(history.location.search).toContain('cursor=c2'));
  }, 30_000);
});

describe('permisos de la ruta y del menú', () => {
  it.each([
    ['admin sin inmobiliaria', meWithPermissions({ 'agency.list': 'network' })],
    [
      'sesión sin ninguna bandeja',
      brokerMeFixture({ permissions: { 'agent_request.create': 'own' } }),
    ],
  ])(
    '%s ve ForbiddenState',
    async (_, me) => {
      setup(me as typeof BROKER);
      mountApp('/solicitudes');
      expect(
        await screen.findByText(es.states.forbiddenTitle, {}, { timeout: 20_000 }),
      ).toBeVisible();
    },
    30_000,
  );

  it('bandeja=enviadas sin read_sent muestra Recibidas', async () => {
    const me = brokerMeFixture({ permissions: { 'agent_request.read_received': 'agency' } });
    const urls = setup(me);
    mountApp('/solicitudes?bandeja=enviadas');
    await heading();
    await waitFor(() => expect(urls.length).toBeGreaterThan(0));
    expect(urls.every((u) => u.pathname.endsWith('/received'))).toBe(true);
    expect(screen.queryByRole('tab', { name: t.tabs.sent })).not.toBeInTheDocument();
  }, 30_000);

  it.each([
    ['broker', BROKER, true],
    ['agent', brokerMeFixture({ permissions: { 'agent_request.read_received': 'agency' } }), true],
    [
      'read_only',
      brokerMeFixture({ permissions: { 'agent_request.read_received': 'agency' } }),
      true,
    ],
    ['admin', meWithPermissions({ 'agency.list': 'network' }), false],
  ])('el ítem Solicitudes para %s: %s', (_, me, visible) => {
    const shown = visibleNavigation(me, navigation).some((item) => item.to === '/solicitudes');
    expect(shown).toBe(visible);
  });
});
