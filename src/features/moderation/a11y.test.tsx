import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  meWithPermissions,
  moderationMetricsFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const ADMIN = meWithPermissions({ 'moderation.read': 'network', 'moderation.decide': 'network' });

function accessibleName(element: Element): string {
  return element.getAttribute('aria-label') || (element.textContent ?? '').trim();
}

beforeEach(() => {
  const base = propertyDetailFixture();
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(ADMIN)),
    http.get('*/v1/moderation/metrics', () => HttpResponse.json(moderationMetricsFixture())),
    http.get('*/v1/moderation/queue', () => HttpResponse.json(moderationQueueFixture())),
    http.get('*/v1/properties/:id', () =>
      HttpResponse.json(
        propertyDetailFixture({ allowedActions: { ...base.allowedActions, moderate: true } }),
      ),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
});

const row = () => screen.findByRole('button', { name: es.moderation.kinds.report });
const panel = () => screen.findByRole('dialog', { name: es.moderation.detail.title });

describe('accesibilidad de moderación', () => {
  it('la pantalla tiene un solo h1, la tabla tiene nombre y todo control tiene nombre', async () => {
    mountApp('/moderacion');
    await row();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('table', { name: es.moderation.list.caption })).toBeInTheDocument();
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('link')]) {
      expect(accessibleName(control), control.outerHTML).not.toBe('');
    }
    expect(
      screen.getByRole('combobox', { name: es.moderation.list.kindLabel }),
    ).toBeInTheDocument();
  });

  it('el panel se abre y se cierra con el teclado y devuelve el foco a la fila', async () => {
    mountApp('/moderacion');
    const opener = await row();
    opener.focus();
    await userEvent.keyboard('{Enter}');
    await panel();
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(opener).toHaveFocus());
  });

  it('el diálogo de decisión tiene título, descripción y devuelve el foco', async () => {
    mountApp('/moderacion');
    await userEvent.click(await row());
    const opener = within(await panel()).getByRole('button', { name: 'Resolver' });
    await userEvent.click(opener);
    expect(
      await screen.findByRole('dialog', { name: es.moderation.decisions.titles.report.resolve }),
    ).toHaveAccessibleDescription(es.moderation.decisions.descriptions.report.resolve);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(opener).toHaveFocus());
  });

  it('el diálogo de suspensión de ficha tiene título y descripción', async () => {
    mountApp('/moderacion');
    await userEvent.click(await row());
    await userEvent.click(
      await within(await panel()).findByRole('button', {
        name: es.moderation.suspension.actions.suspend,
      }),
    );
    expect(
      await screen.findByRole('dialog', { name: es.moderation.suspension.titles.suspend }),
    ).toHaveAccessibleDescription(es.moderation.suspension.descriptions.suspend);
  });

  it('las tarjetas de métricas están en una región con nombre y sus enlaces también', async () => {
    mountApp('/');
    const region = within(await screen.findByRole('region', { name: es.moderation.metrics.title }));
    const links = await region.findAllByRole('link');
    expect(links).toHaveLength(2);
    for (const link of links) expect(accessibleName(link)).not.toBe('');
  });
});
