import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencyDetailFixture, agencySummaryFixture, meWithPermissions } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const ID = agencyDetailFixture().id;
const REVIEWER = meWithPermissions({
  'agency.list': 'network',
  'agency.approve': 'network',
  'agency.request_changes': 'network',
  'agency.reject': 'network',
});

function accessibleName(element: Element): string {
  return element.getAttribute('aria-label') || (element.textContent ?? '').trim();
}

function useBackend() {
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(REVIEWER)),
    http.get('*/v1/agencies', () =>
      HttpResponse.json({ items: [agencySummaryFixture()], nextCursor: null }),
    ),
    http.get(`*/v1/agencies/${ID}`, () => HttpResponse.json(agencyDetailFixture())),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
}

describe('accesibilidad de agencias', () => {
  it('el listado tiene un único h1, una tabla con encabezados y controles con nombre', async () => {
    useBackend();
    mountApp('/agencias');
    await screen.findByText('Inmobiliaria Demo');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const table = screen.getByRole('table', { name: es.agencies.list.caption });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(5);
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('link')]) {
      expect(accessibleName(control), control.outerHTML).not.toBe('');
    }
    expect(screen.getByRole('tablist', { name: es.agencies.list.filterLabel })).toBeVisible();
  });

  it('cada fila tiene un enlace real al detalle, alcanzable y activable con el teclado', async () => {
    useBackend();
    const { history } = mountApp('/agencias');
    const link = await screen.findByRole('link', { name: 'Inmobiliaria Demo' });
    expect(link).toHaveAttribute('href', expect.stringContaining(`/agencias/${ID}`));
    link.focus();
    await userEvent.keyboard('{Enter}');
    expect(history.location.pathname).toBe(`/agencias/${ID}`);
  });

  it('el detalle tiene un único h1 y todo control tiene nombre', async () => {
    useBackend();
    mountApp(`/agencias/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('link')]) {
      expect(accessibleName(control), control.outerHTML).not.toBe('');
    }
  });

  it('el diálogo recibe el foco, se cierra con Escape y el foco vuelve al botón que lo abrió', async () => {
    useBackend();
    mountApp(`/agencias/${ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    const opener = screen.getByRole('button', { name: es.agencies.review.actions.reject });
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name: es.agencies.review.titles.reject });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await waitForDialogClosed();
    expect(opener).toHaveFocus();
  });
});

async function waitForDialogClosed() {
  await screen.findByRole('button', { name: es.agencies.review.actions.reject });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
}

describe('accesibilidad de suspender una inmobiliaria', () => {
  it('el diálogo se abre con teclado, tiene nombre y devuelve el foco al botón', async () => {
    useBackend();
    server.use(
      http.get('*/v1/me', () =>
        HttpResponse.json(
          meWithPermissions({ 'agency.list': 'network', 'agency.suspend': 'network' }),
        ),
      ),
      http.get(`*/v1/agencies/${ID}`, () =>
        HttpResponse.json(agencyDetailFixture({ status: 'active' })),
      ),
    );
    mountApp(`/agencias/${ID}`);
    const opener = await screen.findByRole('button', {
      name: es.agencies.lifecycle.actions.suspend,
    });
    opener.focus();
    await userEvent.keyboard('{Enter}');
    expect(
      await screen.findByRole('dialog', { name: es.agencies.lifecycle.titles.suspend }),
    ).toHaveAccessibleDescription(es.agencies.lifecycle.descriptions.suspend);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(opener).toHaveFocus());
  });
});
