import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

function meWithAgencyStatus(agencyStatus: string | null) {
  return meFixture({
    membership: {
      role: 'broker',
      agencyId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c',
      agencyStatus,
      permissions: {},
      twoFactorRequired: false,
    },
  });
}

const STATUSES = ['pending', 'changes_requested', 'rejected', 'suspended', 'terminated'] as const;

describe('AgencyStatusPage', () => {
  it.each(STATUSES)('con agencyStatus %s muestra su etiqueta y su explicación', async (status) => {
    server.use(http.get('*/v1/me', () => HttpResponse.json(meWithAgencyStatus(status))));
    mountApp('/inmobiliaria-inactiva');
    const copy = es.auth.agencyStatus.statuses[status];
    expect(await screen.findByText(copy.label)).toBeInTheDocument();
    expect(screen.getByText(copy.help)).toBeInTheDocument();
  });

  it('con un estado desconocido muestra el mensaje genérico', async () => {
    server.use(http.get('*/v1/me', () => HttpResponse.json(meWithAgencyStatus('otro'))));
    mountApp('/inmobiliaria-inactiva');
    expect(await screen.findByText(es.auth.agencyStatus.generic.label)).toBeInTheDocument();
    expect(screen.getByText(es.auth.agencyStatus.generic.help)).toBeInTheDocument();
  });

  it('una inmobiliaria activa no ve la pantalla: va al Inicio', async () => {
    server.use(http.get('*/v1/me', () => HttpResponse.json(meWithAgencyStatus('active'))));
    const { history } = mountApp('/inmobiliaria-inactiva');
    await waitFor(() => expect(history.location.pathname).toBe('/'));
  });

  it('Volver a intentar vuelve a pedir /me y, si ya está activa, va al Inicio', async () => {
    let status: string = 'pending';
    server.use(http.get('*/v1/me', () => HttpResponse.json(meWithAgencyStatus(status))));
    const { history } = mountApp('/inmobiliaria-inactiva');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: es.auth.agencyStatus.retry }));
    expect(history.location.pathname).toBe('/inmobiliaria-inactiva');
    status = 'active';
    await user.click(screen.getByRole('button', { name: es.auth.agencyStatus.retry }));
    await waitFor(() => expect(history.location.pathname).toBe('/'));
  });

  it('quien puede renunciar lo hace desde aquí, porque no llega al menú del shell', async () => {
    let left = false;
    server.use(
      http.get('*/v1/me', () => {
        if (left) return HttpResponse.json(meFixture({ membership: null }));
        const me = meWithAgencyStatus('suspended');
        return HttpResponse.json({
          ...me,
          membership: { ...me.membership, permissions: { 'member.terminate': 'own' } },
        });
      }),
      http.post('*/v1/members/me/leave', () => {
        left = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { history } = mountApp('/inmobiliaria-inactiva');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: es.members.leave.menu }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: es.members.leave.confirmLabel }),
      'RENUNCIAR',
    );
    await user.click(within(dialog).getByRole('button', { name: es.members.leave.submit }));
    await waitFor(() => expect(history.location.pathname).toBe('/sin-acceso'));
  });

  it('sin inmobiliaria en la membresía no aparece la opción de dejarla', async () => {
    const me = meWithAgencyStatus('suspended');
    server.use(
      http.get('*/v1/me', () =>
        HttpResponse.json({ ...me, membership: { ...me.membership, agencyId: null } }),
      ),
    );
    mountApp('/inmobiliaria-inactiva');
    expect(
      await screen.findByText(es.auth.agencyStatus.statuses.suspended.label),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: es.members.leave.menu })).not.toBeInTheDocument();
  });

  it('Cerrar sesión termina en el login', async () => {
    let signedOut = false;
    server.use(
      http.get('*/v1/me', () =>
        signedOut
          ? HttpResponse.json(
              { title: 'x', status: 401, code: 'unauthorized' },
              { status: 401, headers: { 'content-type': 'application/problem+json' } },
            )
          : HttpResponse.json(meWithAgencyStatus('suspended')),
      ),
      http.post('*/v1/auth/sign-out', () => {
        signedOut = true;
        return HttpResponse.json({ success: true });
      }),
    );
    const { history } = mountApp('/inmobiliaria-inactiva');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: es.auth.agencyStatus.logout }));
    await waitFor(() => expect(history.location.pathname).toBe('/iniciar-sesion'));
  });
});
