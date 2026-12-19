import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyListItemFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

// El chunk del mapa no se puede descargar (red caída, despliegue nuevo).
vi.mock('./PropertyMap', () => {
  throw new Error('Failed to fetch dynamically imported module');
});

describe('LazyPropertyMap', () => {
  it('si el chunk no carga, el error queda en el panel y la lista sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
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
    mountApp('/inmuebles?vista=mapa');
    const alert = await screen.findByRole('alert', {}, { timeout: 20_000 });
    expect(within(alert).getByText(es.properties.map.failed)).toBeVisible();
    expect(within(alert).getByRole('button', { name: es.properties.map.showList })).toBeVisible();
    expect(await screen.findByRole('link', { name: /50C-1557984/ })).toBeVisible();
    await userEvent.click(within(alert).getByRole('button', { name: es.properties.map.showList }));
  }, 30_000);
});
