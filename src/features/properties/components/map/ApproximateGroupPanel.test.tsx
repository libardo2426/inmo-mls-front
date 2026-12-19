import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PropertyListItem } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { propertyListItemFixture } from '@/test/fixtures';
import { ApproximateGroupPanel } from './ApproximateGroupPanel';

const items = [
  propertyListItemFixture({ id: 'p1', uniqueIdentifier: '50C-1' }),
  propertyListItemFixture({ id: 'p2', uniqueIdentifier: '50C-2', propertyType: 'house' }),
] as PropertyListItem[];

async function renderPanel(onClose = vi.fn()) {
  const root = createRootRoute({
    component: () => <ApproximateGroupPanel items={items} onClose={onClose} />,
  });
  const detail = createRoute({
    getParentRoute: () => root,
    path: '/inmuebles/$propertyId',
    component: () => null,
  });
  const router = createRouter({
    routeTree: root.addChildren([detail]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('dialog');
  return onClose;
}

describe('ApproximateGroupPanel', () => {
  it('lista los inmuebles del grupo con enlace a su ficha', async () => {
    await renderPanel();
    expect(screen.getByRole('dialog', { name: es.properties.map.groupTitle(2) })).toBeVisible();
    const link = screen.getByRole('link', { name: /50C-2/ });
    expect(link).toHaveAttribute('href', '/inmuebles/p2');
    expect(screen.getByRole('link', { name: /50C-1/ })).toHaveAttribute('href', '/inmuebles/p1');
  });

  it('explica que la ubicación es aproximada y se cierra', async () => {
    const onClose = await renderPanel();
    expect(screen.getByText(es.properties.map.approximateNote)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: es.properties.map.close }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('lleva el foco al botón de cerrar y se cierra con Escape', async () => {
    const onClose = await renderPanel();
    expect(screen.getByRole('button', { name: es.properties.map.close })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
