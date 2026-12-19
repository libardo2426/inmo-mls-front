import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyListItemFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

// La fábrica solo corre cuando alguien importa el módulo del mapa.
const mapImported = vi.hoisted(() => vi.fn());
vi.mock('../components/map/PropertyMap', async () => {
  mapImported();
  return await import('@/test/map-double');
});

describe('carga diferida del mapa', () => {
  it('no se importa con vista=lista y sí al pasar a vista=mapa', async () => {
    server.use(
      http.get('*/v1/me', () =>
        HttpResponse.json(meWithPermissions({ 'property.read': 'network' })),
      ),
      http.get('*/v1/properties', () =>
        HttpResponse.json({ items: [propertyListItemFixture()], nextCursor: null }),
      ),
      http.get('*/v1/property-types', () => HttpResponse.json({ items: [] })),
      http.get('*/v1/territory/units/co/:level', () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
    );
    mountApp('/inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    expect(mapImported).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: es.properties.map.view.map }));
    await screen.findByRole('region', { name: /Mapa de inmuebles/ }, { timeout: 20_000 });
    expect(mapImported).toHaveBeenCalledTimes(1);
  }, 30_000);
});
