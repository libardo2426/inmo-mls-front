import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencyDetailFixture, brokerMeFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.onboarding;
const ALL = {
  'agency.read': 'agency',
  'agency.update': 'agency',
  'agency.resubmit': 'agency',
} as const;

function problem(status: number, code: string) {
  return HttpResponse.json(
    { title: 'x', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

function backend(
  status: string,
  permissions: Record<string, 'agency'> = ALL,
  resubmit: () => Response | Promise<Response> = () => new HttpResponse(null, { status: 204 }),
) {
  let current = status;
  const calls = { resubmit: 0, patches: [] as unknown[] };
  server.use(
    http.get('*/v1/me', () => {
      const me = brokerMeFixture({ permissions });
      return HttpResponse.json({ ...me, membership: { ...me.membership, agencyStatus: current } });
    }),
    http.get('*/v1/agencies/:id', () =>
      HttpResponse.json(
        agencyDetailFixture({
          status: current,
          reviewReason: current === 'changes_requested' ? 'El NIT no coincide con el RUT' : null,
        }),
      ),
    ),
    http.get('*/v1/territory/units/co/:level', ({ params }) =>
      HttpResponse.json({
        items:
          params.level === 'department'
            ? [{ code: '05', name: 'Antioquia', level: 'department', parentCode: null }]
            : [{ code: '05001', name: 'Medellín', level: 'municipality', parentCode: '05' }],
        nextCursor: null,
      }),
    ),
    http.patch('*/v1/agencies/:id', async ({ request }) => {
      calls.patches.push(await request.json());
      return HttpResponse.json({ agency: agencyDetailFixture({ status: current }), warnings: [] });
    }),
    http.post('*/v1/agencies/:id/resubmit', async () => {
      calls.resubmit += 1;
      const response = await resubmit();
      if (response.ok) current = 'pending';
      return response;
    }),
  );
  return calls;
}

describe('estado de la solicitud', () => {
  it('pendiente: muestra los datos enviados, sin Corregir ni Reenviar', async () => {
    backend('pending');
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText('Demo S.A.S.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: t.application.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.application.resubmit })).not.toBeInTheDocument();
  });

  it('cargando', async () => {
    backend('pending');
    server.use(
      http.get('*/v1/agencies/:id', async () => {
        await delay('infinite');
        return HttpResponse.json({});
      }),
    );
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText(t.application.loading)).toBeInTheDocument();
  });

  it('error con opción de reintentar', async () => {
    backend('pending');
    server.use(http.get('*/v1/agencies/:id', () => problem(500, 'internal')));
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText(t.application.error)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.states.retry })).toBeInTheDocument();
  });

  it('sin agency.read no pide la solicitud y muestra solo el estado', async () => {
    backend('pending', {});
    let asked = false;
    server.use(
      http.get('*/v1/agencies/:id', () => {
        asked = true;
        return problem(403, 'role_not_allowed');
      }),
    );
    mountApp('/inmobiliaria-inactiva');
    expect(
      await screen.findByText(es.auth.agencyStatus.statuses.pending.label),
    ).toBeInTheDocument();
    expect(asked).toBe(false);
  });

  it('devuelta: muestra el motivo, Corregir y Reenviar', async () => {
    backend('changes_requested');
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText('El NIT no coincide con el RUT')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.application.edit })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t.application.resubmit })).toBeInTheDocument();
  });

  it('sin agency.resubmit no aparece Reenviar', async () => {
    backend('changes_requested', { 'agency.read': 'agency', 'agency.update': 'agency' });
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByRole('link', { name: t.application.edit })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.application.resubmit })).not.toBeInTheDocument();
  });

  it('sin agency.update no aparece Corregir', async () => {
    backend('changes_requested', { 'agency.read': 'agency', 'agency.resubmit': 'agency' });
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByRole('button', { name: t.application.resubmit })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: t.application.edit })).not.toBeInTheDocument();
  });

  it('reenviar pide confirmación, hace un POST y pasa a pendiente', async () => {
    const calls = backend('changes_requested');
    mountApp('/inmobiliaria-inactiva');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t.application.resubmit }));
    expect(await screen.findByRole('dialog')).toHaveTextContent(t.application.resubmitDescription);
    expect(calls.resubmit).toBe(0);
    await user.dblClick(
      screen.getAllByRole('button', { name: t.application.resubmit }).at(-1) as HTMLElement,
    );
    expect(
      await screen.findByText(es.auth.agencyStatus.statuses.pending.label),
    ).toBeInTheDocument();
    expect(calls.resubmit).toBe(1);
  });

  it('si ya no es editable lo dice en español', async () => {
    backend('changes_requested', ALL, () => problem(409, 'agency_not_editable'));
    mountApp('/inmobiliaria-inactiva');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t.application.resubmit }));
    await screen.findByRole('dialog');
    await user.click(
      screen.getAllByRole('button', { name: t.application.resubmit }).at(-1) as HTMLElement,
    );
    expect(await screen.findByText(t.errors.agency_not_editable)).toBeInTheDocument();
  });
});

describe('corregir la solicitud', () => {
  it('precarga los datos y manda solo lo que cambió', async () => {
    const calls = backend('changes_requested');
    const { history } = mountApp('/inmobiliaria-inactiva/corregir');
    const user = userEvent.setup();
    const address = await screen.findByLabelText(t.form.officeAddress);
    expect(address).toHaveValue('Calle 1 # 2-3');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: t.form.municipality })).toHaveTextContent(
        'Medellín, Antioquia',
      ),
    );
    await user.clear(address);
    await user.type(address, 'Carrera 9 # 8-7');
    await user.click(screen.getByRole('button', { name: t.edit.submit }));
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
    expect(calls.patches).toEqual([{ mainOffice: { address: 'Carrera 9 # 8-7' } }]);
  });

  it('sin cambios no hace PATCH y vuelve', async () => {
    const calls = backend('changes_requested');
    const { history } = mountApp('/inmobiliaria-inactiva/corregir');
    const user = userEvent.setup();
    await screen.findByLabelText(t.form.officeAddress);
    await user.click(screen.getByRole('button', { name: t.edit.submit }));
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
    expect(calls.patches).toEqual([]);
  });

  it('si la solicitud no está devuelta vuelve al estado', async () => {
    backend('pending');
    const { history } = mountApp('/inmobiliaria-inactiva/corregir');
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
  });

  it('sin agency.update se ve ForbiddenState y no el formulario', async () => {
    backend('changes_requested', { 'agency.read': 'agency' });
    mountApp('/inmobiliaria-inactiva/corregir');
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.edit.submit })).not.toBeInTheDocument();
  });
});
