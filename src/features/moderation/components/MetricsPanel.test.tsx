import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, moderationMetricsFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const READER = meWithPermissions({ 'moderation.read': 'network' });
const text = es.moderation.metrics;

function setup(respond: () => Response, me = READER) {
  let calls = 0;
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/moderation/metrics', () => {
      calls += 1;
      return respond();
    }),
  );
  mountApp('/');
  return { calls: () => calls };
}
const region = () => screen.findByRole('region', { name: text.title });

describe('métricas en el Inicio', () => {
  it('muestra las cifras del servidor con el locale de la sesión', async () => {
    setup(() => HttpResponse.json(moderationMetricsFixture()));
    const panel = within(await region());
    expect(await panel.findByText('12.345')).toBeInTheDocument();
    for (const value of ['48', '6', '8', '3', '7', '21', '2', '4', '5']) {
      expect(panel.getByText(value)).toBeInTheDocument();
    }
  });

  it('enlaza reportes abiertos y duplicados pendientes a la cola filtrada', async () => {
    setup(() => HttpResponse.json(moderationMetricsFixture()));
    const panel = within(await region());
    expect(await panel.findByRole('link', { name: new RegExp(text.openReports) })).toHaveAttribute(
      'href',
      '/moderacion?kind=report&state=pending',
    );
    expect(panel.getByRole('link', { name: new RegExp(text.pendingDuplicates) })).toHaveAttribute(
      'href',
      '/moderacion?kind=duplicate&state=pending',
    );
  });

  it('sin moderation.read no muestra el panel ni pide las métricas', async () => {
    const { calls } = setup(
      () => HttpResponse.json(moderationMetricsFixture()),
      meWithPermissions({ 'agency.list': 'network' }),
    );
    expect(await screen.findByRole('heading', { level: 1, name: es.nav.home })).toBeVisible();
    expect(screen.queryByRole('region', { name: text.title })).not.toBeInTheDocument();
    expect(calls()).toBe(0);
  });

  it('con todo en cero muestra ceros', async () => {
    setup(() =>
      HttpResponse.json(
        moderationMetricsFixture({
          propertiesByStatus: {},
          activeAgencies: 0,
          reports: { open: 0, resolved: 0, dismissed: 0 },
          pendingDuplicates: 0,
        }),
      ),
    );
    const panel = within(await region());
    expect(await panel.findAllByText('0')).toHaveLength(10);
    expect(panel.queryByText(/undefined|NaN/)).not.toBeInTheDocument();
  });

  it('un estado de inmueble desconocido se muestra con su valor crudo', async () => {
    setup(() =>
      HttpResponse.json(moderationMetricsFixture({ propertiesByStatus: { en_estudio: 77 } })),
    );
    const panel = within(await region());
    expect(await panel.findByText('en_estudio')).toBeInTheDocument();
    expect(panel.getByText('77')).toBeInTheDocument();
  });

  it('un error muestra reintentar y el resto del Inicio sigue', async () => {
    setup(() =>
      HttpResponse.json({ title: 'x', status: 400, code: 'bad_request' }, { status: 400 }),
    );
    const panel = within(await region());
    expect(await panel.findByRole('button', { name: es.states.retry })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: es.nav.home })).toBeVisible();
  });

  it('un 403 muestra «sin permiso» dentro del panel', async () => {
    setup(() => HttpResponse.json({ title: 'x', status: 403, code: 'forbidden' }, { status: 403 }));
    const panel = within(await region());
    expect(await panel.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: es.nav.home })).toBeVisible();
  });
});
