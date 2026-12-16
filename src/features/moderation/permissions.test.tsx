import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { MeResponse } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import {
  agencyDetailFixture,
  brokerMeFixture,
  memberPageFixture,
  meWithPermissions,
  moderationItemFixture,
  moderationMetricsFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const ADMIN = meWithPermissions({
  'moderation.read': 'network',
  'moderation.decide': 'network',
  'property.moderate': 'network',
  'agency.list': 'network',
  'agency.suspend': 'network',
  'agency.reactivate': 'network',
  'member.read': 'network',
});
const COMPLIANCE = meWithPermissions({
  'moderation.read': 'network',
  'agency.list': 'network',
  'member.read': 'network',
});
const AGENCY_ID = agencyDetailFixture().id;

function backend(me: MeResponse, moderate: boolean) {
  const base = propertyDetailFixture();
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/moderation/metrics', () => HttpResponse.json(moderationMetricsFixture())),
    http.get('*/v1/moderation/queue', () =>
      HttpResponse.json(moderationQueueFixture([moderationItemFixture()])),
    ),
    // El servidor decide `allowedActions` según quién consulta.
    http.get('*/v1/properties/:id', () =>
      HttpResponse.json(
        propertyDetailFixture({ allowedActions: { ...base.allowedActions, moderate } }),
      ),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get(`*/v1/agencies/${AGENCY_ID}`, () =>
      HttpResponse.json(agencyDetailFixture({ status: 'active' })),
    ),
    http.get(`*/v1/agencies/${AGENCY_ID}/members`, () => HttpResponse.json(memberPageFixture())),
  );
}

async function openCase() {
  await userEvent.click(await screen.findByRole('button', { name: es.moderation.kinds.report }));
  const panel = within(await screen.findByRole('dialog', { name: es.moderation.detail.title }));
  await panel.findByText('50C-1557984');
  return panel;
}

const ACTIONS = [
  ...Object.values(es.moderation.decisions.actions),
  ...Object.values(es.moderation.suspension.actions),
];

describe('admin', () => {
  it('ve las decisiones y la suspensión de la ficha', async () => {
    backend(ADMIN, true);
    mountApp('/moderacion');
    const panel = await openCase();
    for (const name of ['Resolver', 'Descartar', 'Suspender ficha']) {
      expect(panel.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('ve «Suspender» en una inmobiliaria activa', async () => {
    backend(ADMIN, true);
    mountApp(`/agencias/${AGENCY_ID}`);
    expect(await screen.findByRole('button', { name: 'Suspender' })).toBeInTheDocument();
  });
});

describe('compliance', () => {
  it('ve las métricas en el Inicio', async () => {
    backend(COMPLIANCE, false);
    mountApp('/');
    expect(
      await screen.findByRole('region', { name: es.moderation.metrics.title }),
    ).toBeInTheDocument();
  });

  it('ve la cola y el panel completo, sin ninguna acción', async () => {
    backend(COMPLIANCE, false);
    mountApp('/moderacion');
    const panel = await openCase();
    expect(panel.getByText('Calle 1 # 2-3')).toBeInTheDocument();
    for (const name of ACTIONS) {
      expect(panel.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('ve los miembros de la inmobiliaria y ninguna acción sobre ella', async () => {
    backend(COMPLIANCE, false);
    mountApp(`/agencias/${AGENCY_ID}`);
    expect(await screen.findByText('Luis Demo')).toBeInTheDocument();
    for (const name of ['Suspender', 'Reactivar', 'Aprobar', 'Rechazar']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});

describe('broker', () => {
  it('en /moderacion ve «sin permiso» y el menú no la ofrece', async () => {
    backend(brokerMeFixture(), false);
    mountApp('/moderacion');
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: es.nav.moderation })).not.toBeInTheDocument();
  });

  it('en el Inicio no ve métricas', async () => {
    backend(brokerMeFixture(), false);
    mountApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: es.nav.home })).toBeVisible();
    expect(
      screen.queryByRole('region', { name: es.moderation.metrics.title }),
    ).not.toBeInTheDocument();
  });
});
