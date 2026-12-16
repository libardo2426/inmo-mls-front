import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencyDetailFixture, brokerMeFixture, meFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.onboarding;
const f = t.form;

function problem(status: number, code: string) {
  return HttpResponse.json(
    { title: 'x', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

function created(warnings: object[] = []) {
  return HttpResponse.json({ agency: agencyDetailFixture(), warnings }, { status: 201 });
}

function backend(register: () => Response | Promise<Response> = () => created()) {
  let registered = false;
  const bodies: unknown[] = [];
  const searches: string[] = [];
  server.use(
    http.get('*/v1/me', () => {
      if (!registered) return HttpResponse.json(meFixture({ membership: null }));
      const me = brokerMeFixture({ permissions: { 'agency.read': 'agency' } });
      return HttpResponse.json({
        ...me,
        membership: { ...me.membership, agencyStatus: 'pending' },
      });
    }),
    http.get('*/v1/agencies/:id', () => HttpResponse.json(agencyDetailFixture())),
    http.get('*/v1/territory/units/co/municipality', ({ request }) => {
      const url = new URL(request.url);
      const q = url.searchParams.get('q');
      if (q === null) return HttpResponse.json({ items: [], nextCursor: null });
      searches.push(q);
      return HttpResponse.json({
        items: q.startsWith('med')
          ? [{ code: '05001', name: 'Medellín', level: 'municipality', parentCode: '05' }]
          : [],
        nextCursor: null,
      });
    }),
    http.get('*/v1/territory/units/co/department', () =>
      HttpResponse.json({
        items: [{ code: '05', name: 'Antioquia', level: 'department', parentCode: null }],
        nextCursor: null,
      }),
    ),
    http.post('*/v1/agencies', async ({ request }) => {
      bodies.push(await request.json());
      const response = await register();
      if (response.ok) registered = true;
      return response;
    }),
  );
  return { bodies, searches };
}

type User = ReturnType<typeof userEvent.setup>;

async function fillValid(user: User) {
  await user.type(await screen.findByLabelText(f.tradeName), 'Inmobiliaria Demo');
  await user.type(screen.getByLabelText(f.legalName), 'Demo S.A.S.');
  await user.type(screen.getByLabelText(f.taxId), '9001234567');
  await user.type(screen.getByLabelText(f.officeName), 'Sede principal');
  await user.click(screen.getByRole('button', { name: f.municipality }));
  await user.type(await screen.findByPlaceholderText(f.municipalitySearch), 'mede');
  await user.click(await screen.findByRole('option', { name: 'Medellín, Antioquia' }));
}

const submit = (user: User) => user.click(screen.getByRole('button', { name: t.register.submit }));

describe('registro de inmobiliaria', () => {
  it('envía el cuerpo del contrato y termina en el estado de la solicitud', async () => {
    const { bodies } = backend();
    const { history } = mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    await submit(user);
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
    expect(bodies).toEqual([
      {
        tradeName: 'Inmobiliaria Demo',
        legalName: 'Demo S.A.S.',
        taxIdType: 'NIT',
        taxId: '9001234567',
        email: null,
        phone: null,
        mainOffice: {
          name: 'Sede principal',
          territorialUnitCode: '05001',
          address: null,
          phone: null,
        },
      },
    ]);
  });

  it('no envía un formulario vacío y marca los obligatorios', async () => {
    const { bodies } = backend();
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await screen.findByLabelText(f.tradeName);
    await submit(user);
    expect(await screen.findByLabelText(f.tradeName)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(f.taxId)).toHaveAttribute('aria-invalid', 'true');
    expect(bodies).toEqual([]);
  });

  it('con 2 letras no busca municipios', async () => {
    const { searches } = backend();
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: f.municipality }));
    await user.type(await screen.findByPlaceholderText(f.municipalitySearch), 'me');
    expect(await screen.findByText(f.municipalityMin)).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(searches).toEqual([]);
  });

  it('sin resultados muestra el estado vacío', async () => {
    backend();
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: f.municipality }));
    await user.type(await screen.findByPlaceholderText(f.municipalitySearch), 'zzzz');
    expect(await screen.findByText(f.municipalityEmpty)).toBeInTheDocument();
  });

  it('si la búsqueda falla lo dice', async () => {
    backend();
    server.use(http.get('*/v1/territory/units/co/municipality', () => problem(500, 'internal')));
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: f.municipality }));
    await user.type(await screen.findByPlaceholderText(f.municipalitySearch), 'mede');
    expect(await screen.findByText(f.municipalityError)).toBeInTheDocument();
  });

  it.each([
    [409, 'tax_id_in_use', t.errors.tax_id_in_use],
    [422, 'invalid_tax_id', t.errors.invalid_tax_id],
    [422, 'unknown_territorial_unit', t.errors.unknown_territorial_unit],
    [422, 'invalid_agency_attributes', t.errors.invalid_agency_attributes],
    [403, 'role_not_allowed', t.errors.forbidden],
  ])('%i %s se muestra en español', async (status, code, message) => {
    backend(() => problem(status, code));
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    await submit(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('un 429 bloquea el envío mientras dura la espera', async () => {
    backend(
      () =>
        new HttpResponse(JSON.stringify({ code: 'rate_limited' }), {
          status: 429,
          headers: { 'content-type': 'application/problem+json', 'retry-after': '30' },
        }),
    );
    mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    await submit(user);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: t.register.submit })).toBeDisabled(),
    );
  });

  it('doble clic hace un solo POST', async () => {
    const { bodies } = backend(async () => {
      await delay(150);
      return created();
    });
    const { history } = mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    await user.dblClick(screen.getByRole('button', { name: t.register.submit }));
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
    expect(bodies).toHaveLength(1);
  });

  it('con trade_name_in_use avisa antes de seguir', async () => {
    backend(() => created([{ code: 'trade_name_in_use' }]));
    const { history } = mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    await submit(user);
    expect(await screen.findByText(t.register.tradeNameInUse)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.register.viewStatus }));
    await waitFor(() => expect(history.location.pathname).toBe('/inmobiliaria-inactiva'));
  });

  it('si la sesión venció al enviar, va al login con retorno', async () => {
    let expired = false;
    backend(() => {
      expired = true;
      return problem(401, 'unauthorized');
    });
    const { history } = mountApp('/registrar-inmobiliaria');
    const user = userEvent.setup();
    await fillValid(user);
    server.use(
      http.get('*/v1/me', () =>
        expired ? problem(401, 'unauthorized') : HttpResponse.json(meFixture({ membership: null })),
      ),
    );
    await submit(user);
    await waitFor(() => expect(history.location.pathname).toBe('/iniciar-sesion'));
    expect(history.location.search).toContain('registrar-inmobiliaria');
  });

  it('quien ya tiene membresía no ve el formulario', async () => {
    backend();
    server.use(http.get('*/v1/me', () => HttpResponse.json(meFixture())));
    const { history } = mountApp('/registrar-inmobiliaria');
    await waitFor(() => expect(history.location.pathname).not.toBe('/registrar-inmobiliaria'));
  });
});
