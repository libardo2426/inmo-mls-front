import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, PROPERTY_ID, propertyListItemFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

vi.mock('../components/map/PropertyMap', async () => await import('@/test/map-double'));

const m = es.properties.map;
const READER = meWithPermissions({ 'property.read': 'network' });

function setup(nextCursor: string | null = null, items = [propertyListItemFixture()]) {
  const urls: URL[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(READER)),
    http.get('*/v1/properties', ({ request }) => {
      urls.push(new URL(request.url));
      return HttpResponse.json({ items, nextCursor });
    }),
    http.get('*/v1/property-types', () => HttpResponse.json({ items: [] })),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  return urls;
}
const heading = () =>
  screen.findByRole('heading', { level: 1, name: es.properties.list.title }, { timeout: 20_000 });
const card = () => screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
const mapRegion = () =>
  screen.findByRole('region', { name: 'Mapa de inmuebles (doble)' }, { timeout: 20_000 });

afterEach(() => {
  window.innerWidth = 1024;
});

describe('vista lista | mapa', () => {
  it('el selector escribe vista en la URL y vuelve a lista', async () => {
    setup();
    const { history } = mountApp('/inmuebles');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: m.view.map }));
    await waitFor(() => expect(history.location.search).toContain('vista=mapa'));
    await userEvent.click(screen.getByRole('button', { name: m.view.list }));
    await waitFor(() => expect(history.location.search).not.toContain('vista'));
  }, 30_000);

  it('con vista=mapa se monta el mapa y la lista sigue en pantalla de escritorio', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    await heading();
    expect(await mapRegion()).toBeVisible();
    expect(await card()).toBeVisible();
  }, 30_000);

  it('en móvil el mapa ocupa la pantalla y «Ver lista» vuelve a la lista', async () => {
    window.innerWidth = 500;
    setup();
    const { history } = mountApp('/inmuebles?vista=mapa');
    await heading();
    await mapRegion();
    expect(screen.queryByRole('link', { name: /50C-1557984/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.showList }));
    await waitFor(() => expect(history.location.search).not.toContain('vista'));
  }, 30_000);

  it('enfocar una tarjeta resalta el marcador', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    await heading();
    const region = await mapRegion();
    (await card()).focus();
    await waitFor(() => expect(region).toHaveAttribute('data-highlighted', PROPERTY_ID));
  }, 30_000);

  it('hacer clic en un marcador resalta la tarjeta', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: /marcador 50C-1557984/ }));
    expect(await card()).toHaveAttribute('data-highlighted', 'true');
  }, 30_000);

  it('con más páginas avisa que el mapa muestra solo la actual', async () => {
    setup('c2');
    mountApp('/inmuebles?vista=mapa');
    await heading();
    expect(await screen.findByText(m.moreResults)).toBeVisible();
  }, 30_000);

  it('anuncia el número de resultados en una región aria-live', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    await heading();
    const live = await screen.findByText(m.count(1));
    expect(live.closest('[aria-live="polite"]')).not.toBeNull();
  }, 30_000);
});

describe('fallo del mapa', () => {
  it('un fallo del mapa muestra el error en el panel y la lista sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setup();
    const { history } = mountApp('/inmuebles?vista=mapa');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: 'doble: fallo' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(es.properties.map.failed)).toBeVisible();
    expect(await card()).toBeVisible();
    await userEvent.click(within(alert).getByRole('button', { name: es.properties.map.showList }));
    await waitFor(() => expect(history.location.search).not.toContain('vista'));
  }, 30_000);
});

describe('zona de búsqueda desde el mapa', () => {
  it('buscar en esta zona escribe bbox y borra cursor y near', async () => {
    setup();
    const { history } = mountApp('/inmuebles?vista=mapa&near=6.2,-75.5&radiusM=1000&cursor=c1');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: 'doble: buscar zona' }));
    await waitFor(() => expect(history.location.search).toContain('bbox='));
    expect(history.location.search).not.toContain('near');
    expect(history.location.search).not.toContain('radiusM');
    expect(history.location.search).not.toContain('cursor');
  }, 30_000);

  it('cerca de un punto escribe near y radiusM y borra bbox', async () => {
    setup();
    const { history } = mountApp('/inmuebles?vista=mapa&bbox=-75.5,6.1,-75.4,6.3');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: 'doble: cerca de un punto' }));
    await waitFor(() => expect(history.location.search).toContain('radiusM=2000'));
    expect(history.location.search).toContain('near=');
    expect(history.location.search).not.toContain('bbox');
  }, 30_000);

  it('quitar zona borra bbox y near', async () => {
    setup();
    const { history } = mountApp('/inmuebles?vista=mapa&bbox=-75.5,6.1,-75.4,6.3');
    await heading();
    await userEvent.click(await screen.findByRole('button', { name: 'doble: quitar zona' }));
    await waitFor(() => expect(history.location.search).not.toContain('bbox'));
    expect(history.location.search).toContain('vista=mapa');
  }, 30_000);

  it('sin resultados en vista mapa el mapa sigue visible para elegir otra zona', async () => {
    setup(null, []);
    mountApp('/inmuebles?vista=mapa&bbox=-75.5,6.1,-75.4,6.3');
    await heading();
    expect(await mapRegion()).toBeVisible();
    expect(within(document.body).getByText(es.properties.list.emptyTitle)).toBeVisible();
  }, 30_000);
});
