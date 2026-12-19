import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agentRequestPageFixture, brokerMeFixture, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.agentRequests;
const WAIT = { timeout: 20_000 };
const ME = brokerMeFixture({
  permissions: {
    'property.read': 'network',
    'agent_request.create': 'own',
    'agent_request.read_sent': 'agency',
    'agent_request.close_sent': 'agency',
    'agent_request.read_received': 'agency',
    'agent_request.handle_received': 'agency',
  },
});
const detail = propertyDetailFixture();

function setup() {
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(ME)),
    http.get('*/v1/agent-requests/received', () => HttpResponse.json(agentRequestPageFixture())),
    http.get('*/v1/agent-requests/sent', () => HttpResponse.json(agentRequestPageFixture())),
    http.get(`*/v1/properties/${detail.id}`, () => HttpResponse.json(detail)),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
}

async function dialogFlow(opener: HTMLElement, name: string) {
  await userEvent.click(opener);
  const dialog = await screen.findByRole('dialog', { name });
  for (const control of [
    ...within(dialog).queryAllByRole('textbox'),
    ...within(dialog).queryAllByRole('combobox'),
  ]) {
    expect(control, control.outerHTML).toHaveAccessibleName();
  }
  await userEvent.click(within(dialog).getByRole('button', { name: t.actions.cancel }));
  await waitFor(() => expect(opener).toHaveFocus());
}

describe('accesibilidad de solicitudes', () => {
  it('lista: un h1, pestañas, filtro con etiqueta, tabla con nombre y botones únicos', async () => {
    setup();
    mountApp('/solicitudes');
    await screen.findByRole('heading', { level: 1, name: t.title }, WAIT);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('tablist', { name: t.tabsLabel })).toBeVisible();
    expect(screen.getByLabelText(t.filters.status)).toBeVisible();
    expect(await screen.findByRole('table', { name: t.caption.received })).toBeVisible();
    for (const button of screen.getAllByRole('button')) {
      expect(button, button.outerHTML).toHaveAccessibleName();
    }
  }, 30_000);

  it('responder y cerrar: diálogos con nombre, campos con etiqueta y foco devuelto', async () => {
    setup();
    mountApp('/solicitudes');
    await screen.findByRole('heading', { level: 1, name: t.title }, WAIT);
    const answer = await screen.findByRole('button', {
      name: new RegExp(`^${t.actions.answer}`),
    });
    await dialogFlow(answer, t.answer.title);
    const close = screen.getByRole('button', { name: new RegExp(`^${t.actions.close}`) });
    await dialogFlow(close, t.closeDialog.title);
  }, 40_000);

  it('solicitar desde la ficha: diálogo con nombre, campos con etiqueta y foco devuelto', async () => {
    setup();
    mountApp(`/inmuebles/${detail.id}`);
    await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, WAIT);
    const open = await screen.findByRole('button', { name: t.request.open });
    await dialogFlow(open, t.request.title);
  }, 40_000);
});
