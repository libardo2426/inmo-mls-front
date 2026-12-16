import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.auth.signUp;

function backend(signUp: () => Response = () => HttpResponse.json({})) {
  let signedIn = false;
  const bodies: Record<string, unknown[]> = { 'sign-up': [], 'sign-in': [] };
  server.use(
    http.get('*/v1/me', () =>
      signedIn
        ? HttpResponse.json(meFixture({ membership: null }))
        : HttpResponse.json({ code: 'unauthorized' }, { status: 401 }),
    ),
    http.post('*/v1/auth/sign-up/email', async ({ request }) => {
      bodies['sign-up']?.push(await request.json());
      return signUp();
    }),
    http.post('*/v1/auth/sign-in/email', async ({ request }) => {
      bodies['sign-in']?.push(await request.json());
      signedIn = true;
      return HttpResponse.json({});
    }),
  );
  return bodies;
}

async function fill(password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText(t.name), 'Ana Pérez');
  await user.type(screen.getByLabelText(t.email), 'ana@demo.test');
  await user.type(screen.getByLabelText(t.password), password);
  await user.click(screen.getByRole('button', { name: t.submit }));
}

describe('SignUpPage', () => {
  it('crea la cuenta, inicia sesión y termina en /sin-acceso', async () => {
    const bodies = backend();
    const { history } = mountApp('/crear-cuenta');
    await fill('una-clave-larga');
    await waitFor(() => expect(history.location.pathname).toBe('/sin-acceso'));
    expect(bodies['sign-up']).toEqual([
      { name: 'Ana Pérez', email: 'ana@demo.test', password: 'una-clave-larga' },
    ]);
    expect(bodies['sign-in']).toEqual([{ email: 'ana@demo.test', password: 'una-clave-larga' }]);
  });

  it('con 11 caracteres no envía y lo explica', async () => {
    const bodies = backend();
    mountApp('/crear-cuenta');
    await fill('12345678901');
    expect(await screen.findByRole('alert')).toHaveTextContent(t.passwordShort);
    expect(bodies['sign-up']).toEqual([]);
  });

  it('sin nombre o con correo inválido no envía', async () => {
    const bodies = backend();
    mountApp('/crear-cuenta');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.validation);
    expect(bodies['sign-up']).toEqual([]);
  });

  it('si el correo ya existe lo dice en español', async () => {
    backend(() => HttpResponse.json({ code: 'USER_ALREADY_EXISTS' }, { status: 422 }));
    mountApp('/crear-cuenta');
    await fill('una-clave-larga');
    expect(await screen.findByRole('alert')).toHaveTextContent(es.auth.errors.userExists);
  });

  it('se llega desde el login y se puede volver', async () => {
    backend();
    const { history } = mountApp('/iniciar-sesion');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: es.auth.login.createAccount }));
    await waitFor(() => expect(history.location.pathname).toBe('/crear-cuenta'));
    await user.click(await screen.findByRole('link', { name: t.haveAccount }));
    await waitFor(() => expect(history.location.pathname).toBe('/iniciar-sesion'));
  });
});
