import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  BROKER_AGENCY_ID,
  brokerMeFixture,
  meWithPermissions,
  propertyListItemFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const BROKER = brokerMeFixture({ permissions: { 'property.read': 'network' } });
const page = (items: unknown[]) => HttpResponse.json({ items, nextCursor: null });
const empty = () => page([]);

function setup(
  respond: () => Response | Promise<Response> = () => page([propertyListItemFixture()]),
  me = BROKER,
) {
  const seen: URL[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/properties', ({ request }) => {
      seen.push(new URL(request.url));
      return respond();
    }),
    http.get('*/v1/property-types', () => HttpResponse.json({ items: [] })),
    http.get('*/v1/territory/units/co/:level', () => empty()),
  );
  return seen;
}

describe('Mis inmuebles', () => {
  it('pide /v1/properties con agencyId de la sesión y no lo escribe en la URL', async () => {
    const seen = setup();
    const { history } = mountApp('/mis-inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ });
    expect(seen[0]?.searchParams.get('agencyId')).toBe(BROKER_AGENCY_ID);
    expect(history.location.search).not.toContain('agency');
    expect(screen.getByRole('heading', { level: 1, name: es.properties.mine.title })).toBeVisible();
  });

  it('el enlace de cada tarjeta lleva from=mine', async () => {
    setup();
    mountApp('/mis-inmuebles');
    expect(await screen.findByRole('link', { name: /50C-1557984/ })).toHaveAttribute(
      'href',
      expect.stringContaining('from=mine'),
    );
  });

  it('muestra carga', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    setup(async () => {
      await gate;
      return empty();
    });
    mountApp('/mis-inmuebles');
    expect(await screen.findByRole('status', { name: es.states.loading })).toBeInTheDocument();
    release();
    await screen.findByText(es.properties.list.emptyTitle);
  });

  it('muestra vacío', async () => {
    setup(empty);
    mountApp('/mis-inmuebles');
    expect(await screen.findByText(es.properties.list.emptyTitle)).toBeVisible();
  });

  it('muestra error con reintento', async () => {
    let fail = true;
    setup(() =>
      fail
        ? HttpResponse.json({ title: 'x', status: 500, code: 'internal' }, { status: 500 })
        : empty(),
    );
    mountApp('/mis-inmuebles');
    const alert = await screen.findByRole('alert');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: es.states.retry }));
    await screen.findByText(es.properties.list.emptyTitle);
  });

  it('un agency ajeno en la URL no reemplaza el de la sesión', async () => {
    const seen = setup(empty);
    mountApp('/mis-inmuebles?agency=0192a3b4-0000-7000-8000-0000000000aa');
    await screen.findByText(es.properties.list.emptyTitle);
    expect(seen.map((url) => url.searchParams.get('agencyId'))).toEqual([BROKER_AGENCY_ID]);
  });

  it('no muestra filtro de inmobiliaria ni pestaña Histórico', async () => {
    setup(
      empty,
      brokerMeFixture({ permissions: { 'property.read': 'network', 'agency.list': 'network' } }),
    );
    mountApp('/mis-inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await userEvent.click(screen.getByRole('button', { name: es.properties.search.filters }));
    expect(
      screen.queryByRole('combobox', { name: es.properties.search.agency }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('aplicar un filtro se queda en /mis-inmuebles', async () => {
    const seen = setup(empty);
    const { history } = mountApp('/mis-inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await userEvent.type(
      screen.getByRole('searchbox', { name: es.properties.search.query }),
      'casa{Enter}',
    );
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('q')).toBe('casa'));
    expect(history.location.pathname).toBe('/mis-inmuebles');
  });

  it('sin property.read muestra ForbiddenState', async () => {
    setup(empty, brokerMeFixture({ permissions: {} }));
    mountApp('/mis-inmuebles');
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
  });

  it('una sesión sin agencyId termina en /inmuebles', async () => {
    setup(empty, meWithPermissions({ 'property.read': 'network' }));
    const { history } = mountApp('/mis-inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    expect(history.location.pathname).toBe('/inmuebles');
  });

  it('muestra Nuevo inmueble solo con property.create', async () => {
    setup(() => page([propertyListItemFixture()]), BROKER);
    mountApp('/mis-inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ });
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: es.nav.newProperty }),
    ).not.toBeInTheDocument();
  });

  it('con property.create el enlace Nuevo inmueble lleva al asistente', async () => {
    const me = brokerMeFixture({
      permissions: { 'property.read': 'network', 'property.create': 'agency' },
    });
    setup(() => page([propertyListItemFixture()]), me);
    mountApp('/mis-inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ });
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: es.nav.newProperty }),
    ).toHaveAttribute('href', '/inmuebles/nuevo?paso=ubicacion');
  });
});
