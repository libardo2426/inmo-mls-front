import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  agencyDetailFixture,
  memberFixture,
  memberPageFixture,
  meWithPermissions,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const ID = agencyDetailFixture().id;
const PATH = `/agencias/${ID}`;
const LIST_ME = meWithPermissions({ 'agency.list': 'network' });

function useMe(me = LIST_ME) {
  server.use(http.get('*/v1/me', () => HttpResponse.json(me)));
}
function useDetail(detail: object = agencyDetailFixture()) {
  server.use(http.get(`*/v1/agencies/${ID}`, () => HttpResponse.json(detail)));
}
function useTerritory(
  municipality: () => Response = () =>
    HttpResponse.json({
      items: [{ code: '05001', name: 'Medellín', level: 'municipality', parentCode: '05' }],
      nextCursor: null,
    }),
  department: () => Response = () =>
    HttpResponse.json({
      items: [{ code: '05', name: 'Antioquia', level: 'department', parentCode: null }],
      nextCursor: null,
    }),
) {
  server.use(
    http.get('*/v1/territory/units/co/municipality', municipality),
    http.get('*/v1/territory/units/co/department', department),
  );
}

beforeEach(() => {
  useMe();
  useTerritory();
});

describe('detalle de agencia', () => {
  it('muestra los datos de la solicitud', async () => {
    useDetail();
    mountApp(PATH);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' }),
    ).toBeVisible();
    for (const text of [
      'Demo S.A.S.',
      'NIT 900123456',
      'contacto@demo.test',
      '3001234567',
      es.agencies.status.pending,
      '01/11/2026',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it('organiza los datos en regiones nombradas con términos y definiciones', async () => {
    useDetail();
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    for (const name of [
      es.agencies.detail.sections.application,
      es.agencies.detail.sections.office,
    ]) {
      expect(screen.getByRole('region', { name })).toBeVisible();
    }
    const application = screen.getByRole('region', {
      name: es.agencies.detail.sections.application,
    });
    expect(within(application).getAllByRole('term').length).toBeGreaterThan(0);
    expect(within(application).getAllByRole('definition').length).toBeGreaterThan(0);
  });

  it('un dato nulo muestra «No informado»', async () => {
    useDetail(agencyDetailFixture({ email: null }));
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1 });
    const application = screen.getByRole('region', {
      name: es.agencies.detail.sections.application,
    });
    expect(within(application).getAllByText(es.agencies.detail.none).length).toBeGreaterThan(0);
  });

  it('muestra reviewReason y reviewedAt solo si existen', async () => {
    useDetail();
    const first = mountApp(PATH);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(es.agencies.detail.fields.reviewReason)).not.toBeInTheDocument();
    first.unmount();

    useDetail(
      agencyDetailFixture({
        status: 'changes_requested',
        reviewReason: 'Falta el RUT',
        reviewedAt: '2026-11-02T15:00:00.000Z',
      }),
    );
    mountApp(PATH);
    expect(await screen.findByText('Falta el RUT')).toBeInTheDocument();
    expect(screen.getByText(es.agencies.detail.fields.reviewedAt)).toBeInTheDocument();
    expect(screen.getByText('02/11/2026')).toBeInTheDocument();
  });

  it('muestra la sede con «Municipio, Departamento» resuelto', async () => {
    useDetail();
    mountApp(PATH);
    expect(await screen.findByText('Medellín, Antioquia')).toBeInTheDocument();
    expect(screen.getByText('Calle 1 # 2-3')).toBeInTheDocument();
  });

  it('si el territorio falla muestra el código y el resto del detalle sigue visible', async () => {
    useDetail();
    useTerritory(() => HttpResponse.json({ title: 'x' }, { status: 500 }));
    mountApp(PATH);
    expect(await screen.findByText('05001')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Inmobiliaria Demo' })).toBeVisible();
    expect(screen.getByText('Demo S.A.S.')).toBeInTheDocument();
  });

  it('404 agency_not_found muestra el texto propio sin romper el shell', async () => {
    server.use(
      http.get(`*/v1/agencies/${ID}`, () =>
        HttpResponse.json(
          { title: 'No existe', status: 404, code: 'agency_not_found' },
          { status: 404, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    mountApp(PATH);
    expect(await screen.findByText(es.agencies.errors.notFound)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: es.shell.mainNav })).toBeInTheDocument();
  });

  it('mientras carga muestra un estado de carga', async () => {
    server.use(http.get(`*/v1/agencies/${ID}`, () => new Promise<Response>(() => undefined)));
    mountApp(PATH);
    expect(await screen.findByRole('status', { name: es.states.loading })).toBeInTheDocument();
  });

  it('sin agency.list muestra «sin permiso»', async () => {
    useMe(meWithPermissions({ 'agency.read': 'network' }));
    useDetail();
    mountApp(PATH);
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
  });

  it('con solo agency.list (compliance) no hay ningún botón de acción', async () => {
    useDetail();
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    const main = screen.getByRole('main');
    const header = screen.getByRole('banner');
    const screenButtons = within(main)
      .queryAllByRole('button')
      .filter((button) => !header.contains(button));
    expect(screenButtons).toHaveLength(0);
    expect(within(main).getByRole('link', { name: es.agencies.detail.back })).toBeInTheDocument();
  });

  it('«Volver al listado» conserva el filtro de la URL', async () => {
    useDetail();
    mountApp(`${PATH}?status=rejected`);
    const back = await screen.findByRole('link', { name: es.agencies.detail.back });
    expect(back).toHaveAttribute('href', expect.stringContaining('status=rejected'));
  });
});

const REVIEWER_ME = meWithPermissions({
  'agency.list': 'network',
  'agency.approve': 'network',
  'agency.request_changes': 'network',
  'agency.reject': 'network',
});

describe('acciones de revisión en el detalle', () => {
  beforeEach(() => useMe(REVIEWER_ME));

  const actionButton = (name: string) => screen.getByRole('button', { name });

  it('con permisos y estado pending aparecen los tres botones', async () => {
    useDetail();
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    for (const label of Object.values(es.agencies.review.actions)) {
      expect(actionButton(label)).toBeEnabled();
    }
  });

  it.each(['changes_requested', 'active', 'rejected'])(
    'con estado %s no aparece ninguno',
    async (status) => {
      useDetail(agencyDetailFixture({ status }));
      mountApp(PATH);
      await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
      for (const label of Object.values(es.agencies.review.actions)) {
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
    },
  );

  it('tras aprobar vuelve al listado con el filtro y muestra el aviso de éxito', async () => {
    useDetail();
    server.use(
      http.post(`*/v1/agencies/${ID}/approve`, () => new HttpResponse(null, { status: 204 })),
      http.get('*/v1/agencies', () => HttpResponse.json({ items: [], nextCursor: null })),
    );
    const { history } = mountApp(`${PATH}?status=pending`);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    await userEvent.click(actionButton(es.agencies.review.actions.approve));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: es.agencies.review.actions.approve }),
    );
    expect(await screen.findByText(es.agencies.review.done.approve)).toBeInTheDocument();
    expect(history.location.pathname).toBe('/agencias');
    expect(history.location.search).toContain('status=pending');
  });

  it('tras un 409 se queda en el detalle, lo recarga y avisa que otra persona la revisó', async () => {
    let detailCalls = 0;
    server.use(
      http.get(`*/v1/agencies/${ID}`, () => {
        detailCalls += 1;
        return HttpResponse.json(
          agencyDetailFixture({ status: detailCalls > 1 ? 'active' : 'pending' }),
        );
      }),
      http.post(`*/v1/agencies/${ID}/approve`, () =>
        HttpResponse.json(
          { title: 'x', status: 409, code: 'agency_not_reviewable' },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    const { history } = mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    await userEvent.click(actionButton(es.agencies.review.actions.approve));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: es.agencies.review.actions.approve }),
    );
    expect(await screen.findByText(es.agencies.review.conflict)).toBeInTheDocument();
    expect(
      screen.getByText(es.agencies.review.conflict).closest('[data-slot="alert"]'),
    ).toHaveAttribute('data-variant', 'warning');
    expect(history.location.pathname).toBe(PATH);
    expect(detailCalls).toBeGreaterThan(1);
    expect(
      screen.queryByRole('button', { name: es.agencies.review.actions.approve }),
    ).not.toBeInTheDocument();
  });

  it('mientras una acción está en curso los botones del detalle están deshabilitados', async () => {
    useDetail();
    server.use(
      http.post(`*/v1/agencies/${ID}/approve`, () => new Promise<Response>(() => undefined)),
    );
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    await userEvent.click(actionButton(es.agencies.review.actions.approve));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: es.agencies.review.actions.approve }),
    );
    await vi.waitFor(() =>
      expect(
        screen.getByRole('button', { name: es.agencies.review.actions.reject, hidden: true }),
      ).toBeDisabled(),
    );
  });
});

describe('miembros en el detalle', () => {
  const members = [memberFixture()];

  it('con member.read aparece la región «Miembros» con la tabla', async () => {
    useMe(meWithPermissions({ 'agency.list': 'network', 'member.read': 'network' }));
    useDetail();
    server.use(
      http.get(`*/v1/agencies/${ID}/members`, () => HttpResponse.json(memberPageFixture(members))),
    );
    mountApp(PATH);
    const region = await screen.findByRole('region', { name: es.members.title });
    expect(await within(region).findByText('Luis Demo')).toBeInTheDocument();
    expect(within(region).getByRole('table', { name: es.members.caption })).toBeVisible();
  });

  it('sin member.read no hay región ni se piden los miembros', async () => {
    let requested = false;
    useDetail();
    server.use(
      http.get(`*/v1/agencies/${ID}/members`, () => {
        requested = true;
        return HttpResponse.json(memberPageFixture(members));
      }),
    );
    mountApp(PATH);
    await screen.findByRole('heading', { level: 1, name: 'Inmobiliaria Demo' });
    expect(screen.queryByRole('region', { name: es.members.title })).not.toBeInTheDocument();
    expect(requested).toBe(false);
  });
});

describe('suspender y reactivar', () => {
  const ADMIN = meWithPermissions({
    'agency.list': 'network',
    'agency.suspend': 'network',
    'agency.reactivate': 'network',
    'member.read': 'network',
    'member.terminate_any': 'network',
  });
  const text = es.agencies.lifecycle;

  /** Backend con estado: el detalle devuelve `status` y la acción lo cambia a `next`. */
  function mockLifecycle(initial: string, action: string, next: string) {
    let status = initial;
    const bodies: string[] = [];
    server.use(
      http.get('*/v1/me', () => HttpResponse.json(ADMIN)),
      http.get(`*/v1/agencies/${ID}`, () => HttpResponse.json(agencyDetailFixture({ status }))),
      http.get(`*/v1/agencies/${ID}/members`, () => HttpResponse.json(memberPageFixture())),
      http.post(`*/v1/agencies/${ID}/${action}`, async ({ request }) => {
        bodies.push(await request.text());
        status = next;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return bodies;
  }

  const button = (name: string) => screen.queryByRole('button', { name });

  it('con la agencia activa ofrece «Suspender» y no «Reactivar»', async () => {
    mockLifecycle('active', 'suspend', 'suspended');
    mountApp(PATH);
    expect(await screen.findByRole('button', { name: text.actions.suspend })).toBeVisible();
    expect(button(text.actions.reactivate)).not.toBeInTheDocument();
  });

  it('con la agencia suspendida ofrece «Reactivar» y no «Suspender»', async () => {
    mockLifecycle('suspended', 'reactivate', 'active');
    mountApp(PATH);
    expect(await screen.findByRole('button', { name: text.actions.reactivate })).toBeVisible();
    expect(button(text.actions.suspend)).not.toBeInTheDocument();
  });

  it.each(['active', 'suspended'])('compliance no ve acciones con estado %s', async (status) => {
    mockLifecycle(status, 'suspend', status);
    useMe(meWithPermissions({ 'agency.list': 'network', 'member.read': 'network' }));
    mountApp(PATH);
    expect(await screen.findByText('Luis Demo')).toBeInTheDocument();
    expect(button(text.actions.suspend)).not.toBeInTheDocument();
    expect(button(text.actions.reactivate)).not.toBeInTheDocument();
  });

  it.each(['pending', 'rejected'])('con estado %s no ofrece ninguna', async (status) => {
    mockLifecycle(status, 'suspend', status);
    mountApp(PATH);
    expect(await screen.findByRole('heading', { level: 1 })).toBeVisible();
    expect(button(text.actions.suspend)).not.toBeInTheDocument();
    expect(button(text.actions.reactivate)).not.toBeInTheDocument();
  });

  it('suspender exige motivo y nombre comercial, envía el motivo y se queda en la página ya suspendida', async () => {
    const bodies = mockLifecycle('active', 'suspend', 'suspended');
    const { history } = mountApp(PATH);
    await userEvent.click(await screen.findByRole('button', { name: text.actions.suspend }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirm = dialog.getByRole('button', { name: text.actions.suspend });
    await userEvent.type(
      dialog.getByRole('textbox', { name: es.agencies.review.reasonLabel }),
      'Incumplió el reglamento',
    );
    expect(confirm).toBeDisabled();
    await userEvent.type(
      dialog.getByRole('textbox', {
        name: es.agencies.review.confirmNameLabel('Inmobiliaria Demo'),
      }),
      'inmobiliaria demo',
    );
    await userEvent.click(confirm);
    expect(await screen.findByText(text.done.suspend)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: text.actions.reactivate })).toBeVisible();
    expect(bodies.map((b) => JSON.parse(b) as unknown)).toEqual([
      { reason: 'Incumplió el reglamento' },
    ]);
    expect(history.location.pathname).toBe(PATH);
  });

  it('reactivar es una confirmación sin campos y envía POST sin cuerpo', async () => {
    const bodies = mockLifecycle('suspended', 'reactivate', 'active');
    mountApp(PATH);
    await userEvent.click(await screen.findByRole('button', { name: text.actions.reactivate }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: text.actions.reactivate }));
    expect(await screen.findByText(text.done.reactivate)).toBeInTheDocument();
    expect(bodies).toEqual(['']);
  });

  it('409 agency_not_suspended cierra el diálogo, avisa y recarga el detalle', async () => {
    let status = 'suspended';
    mockLifecycle('suspended', 'otra', 'active');
    server.use(
      http.get(`*/v1/agencies/${ID}`, () => HttpResponse.json(agencyDetailFixture({ status }))),
      http.post(`*/v1/agencies/${ID}/reactivate`, () => {
        status = 'active';
        return HttpResponse.json(
          { title: 'x', status: 409, code: 'agency_not_suspended' },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        );
      }),
    );
    mountApp(PATH);
    await userEvent.click(await screen.findByRole('button', { name: text.actions.reactivate }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: text.actions.reactivate,
      }),
    );
    expect(await screen.findByText(es.agencies.errors.notSuspended)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: text.actions.suspend })).toBeVisible();
  });

  it('403 two_factor_required lleva a activar la verificación en dos pasos', async () => {
    mockLifecycle('suspended', 'otra', 'active');
    server.use(
      http.post(`*/v1/agencies/${ID}/reactivate`, () =>
        HttpResponse.json(
          { title: 'x', status: 403, code: 'two_factor_required' },
          { status: 403, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    const { history } = mountApp(PATH);
    // La fixture ya tiene 2FA, así que la guarda de esa pantalla rebota después: se registra el paso.
    const visited: string[] = [];
    history.subscribe(() => visited.push(history.location.pathname));
    await userEvent.click(await screen.findByRole('button', { name: text.actions.reactivate }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: text.actions.reactivate,
      }),
    );
    await vi.waitFor(() => expect(visited).toContain('/activar-2fa'));
  });

  it('con la agencia suspendida los miembros siguen visibles y no se ofrece terminarlos', async () => {
    mockLifecycle('suspended', 'reactivate', 'active');
    mountApp(PATH);
    expect(await screen.findByText('Luis Demo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Terminar/ })).not.toBeInTheDocument();
  });
});
