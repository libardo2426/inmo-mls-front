import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

function problem(status: number, code: string) {
  return HttpResponse.json(
    { title: 'x', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

describe('NoAccessPage', () => {
  it('se muestra con /me 200 y membership null, con Cerrar sesión', async () => {
    let signedOut = false;
    server.use(
      http.get('*/v1/me', () =>
        signedOut
          ? problem(401, 'unauthorized')
          : HttpResponse.json(meFixture({ membership: null })),
      ),
      http.post('*/v1/auth/sign-out', () => {
        signedOut = true;
        return HttpResponse.json({ success: true });
      }),
    );
    const { history } = mountApp('/sin-acceso');
    expect(
      await screen.findByRole('heading', { level: 1, name: es.auth.noAccess.title }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.auth.noAccess.logout }));
    await waitFor(() => expect(history.location.pathname).toBe('/iniciar-sesion'));
  });

  it('se muestra con 403 no_membership', async () => {
    server.use(http.get('*/v1/me', () => problem(403, 'no_membership')));
    mountApp('/sin-acceso');
    expect(
      await screen.findByRole('heading', { level: 1, name: es.auth.noAccess.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.auth.noAccess.logout })).toBeInTheDocument();
  });

  it('ofrece registrar la inmobiliaria', async () => {
    server.use(http.get('*/v1/me', () => problem(403, 'no_membership')));
    const { history } = mountApp('/sin-acceso');
    await userEvent.click(
      await screen.findByRole('button', { name: es.auth.noAccess.register.action }),
    );
    await waitFor(() => expect(history.location.pathname).toBe('/registrar-inmobiliaria'));
  });

  it('un enlace de invitación pegado lleva a aceptarla, sin el token en la URL', async () => {
    let token: unknown = null;
    server.use(
      http.get('*/v1/me', () => problem(403, 'no_membership')),
      http.post('*/v1/invitations/preview', async ({ request }) => {
        token = ((await request.json()) as { token: string }).token;
        return problem(404, 'invitation_not_found');
      }),
    );
    const { history } = mountApp('/sin-acceso');
    const user = userEvent.setup();
    await user.type(
      await screen.findByLabelText(es.invitations.paste.label),
      'https://app.test/invitaciones/aceptar#token=pegado',
    );
    await user.click(screen.getByRole('button', { name: es.invitations.paste.submit }));
    await waitFor(() => expect(history.location.pathname).toBe('/invitaciones/aceptar'));
    expect(history.location.hash).toBe('');
    await waitFor(() => expect(token).toBe('pegado'));
  });

  it('un enlace que no es de invitación muestra el error y no navega', async () => {
    server.use(http.get('*/v1/me', () => problem(403, 'no_membership')));
    const { history } = mountApp('/sin-acceso');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(es.invitations.paste.label), 'hola');
    await user.click(screen.getByRole('button', { name: es.invitations.paste.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(es.invitations.paste.invalid);
    expect(history.location.pathname).toBe('/sin-acceso');
  });

  it('con /me 401 redirige a login', async () => {
    server.use(http.get('*/v1/me', () => problem(401, 'unauthorized')));
    const { history } = mountApp('/sin-acceso');
    await waitFor(() => expect(history.location.pathname).toBe('/iniciar-sesion'));
  });

  it('con membresía válida redirige a /', async () => {
    server.use(http.get('*/v1/me', () => HttpResponse.json(meFixture())));
    const { history } = mountApp('/sin-acceso');
    await waitFor(() => expect(history.location.pathname).toBe('/'));
  });

  it('un usuario sin membresía que abre / termina en /sin-acceso', async () => {
    server.use(http.get('*/v1/me', () => problem(403, 'no_membership')));
    const { history } = mountApp('/');
    await waitFor(() => expect(history.location.pathname).toBe('/sin-acceso'));
  });
});
