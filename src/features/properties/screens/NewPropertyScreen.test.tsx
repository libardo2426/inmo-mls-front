import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  brokerMeFixture,
  propertyDefinitionsFixture,
  propertyTypesFixture,
  readOnlyMeFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.properties.form;
const f = t.fields;
const PROPERTY = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a60';
const DUPLICATE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a62';
const BROKER = brokerMeFixture({
  permissions: { 'property.read': 'network', 'property.create': 'agency' },
});
const LOT = propertyDefinitionsFixture({
  propertyType: { code: 'lot', label: 'Lote' },
  groups: [
    {
      code: 'general',
      label: 'General',
      fields: [{ code: 'bedrooms', label: 'Habitaciones', type: 'integer', required: false }],
      features: [{ code: 'elevator', label: 'Ascensor' }],
    },
  ],
});

const problem = (status: number, code: string, details?: object) =>
  HttpResponse.json(
    { title: 'Falló', status, code, ...(details ? { details } : {}) },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

function backend(
  register: (body: unknown) => Response | Promise<Response> = () =>
    HttpResponse.json(
      { propertyId: PROPERTY, mandateId: DUPLICATE, possibleDuplicates: [DUPLICATE] },
      { status: 201 },
    ),
  me = BROKER,
) {
  const bodies: unknown[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/property-types', () => HttpResponse.json(propertyTypesFixture())),
    http.get('*/v1/property-types/:code/definitions', ({ params }) =>
      HttpResponse.json(params.code === 'lot' ? LOT : propertyDefinitionsFixture()),
    ),
    http.get('*/v1/territory/units/co/municipality', ({ request }) => {
      const q = new URL(request.url).searchParams.get('q');
      return HttpResponse.json({
        items: q?.startsWith('med')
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
    http.get('*/v1/properties/:id', () => new HttpResponse(null, { status: 404 })),
    http.post('*/v1/properties', async ({ request }) => {
      const body = await request.json();
      bodies.push(body);
      return register(body);
    }),
  );
  return { bodies };
}

type User = ReturnType<typeof userEvent.setup>;
const WAIT = { timeout: 20_000 };

async function fillLocation(user: User, type = 'apartment') {
  await user.selectOptions(
    await screen.findByLabelText(new RegExp(f.propertyType), {}, WAIT),
    type,
  );
  await user.type(screen.getByLabelText(/Matrícula inmobiliaria/), '50C-1557984');
  await user.click(screen.getByRole('button', { name: f.territorialUnitCode }));
  await user.type(
    await screen.findByPlaceholderText(es.territory.select.municipalitySearch),
    'mede',
  );
  await user.click(await screen.findByRole('option', { name: 'Medellín, Antioquia' }));
  await user.type(screen.getByLabelText(/^Dirección( \*)?$/), 'Calle 1 # 2-3');
}

const next = (user: User) => user.click(screen.getByRole('button', { name: t.next }));

async function fillCharacteristics(user: User) {
  await user.type(await screen.findByLabelText(/Habitaciones/, {}, WAIT), '3');
}

async function fillMandate(user: User) {
  await user.selectOptions(
    await screen.findByLabelText(new RegExp(f.mandateType), {}, WAIT),
    'exclusive',
  );
  await user.type(screen.getByLabelText(new RegExp(f.startDate)), '2026-11-01');
  await user.type(screen.getByLabelText(new RegExp(f.endDate)), '2027-05-01');
  await user.type(screen.getByLabelText(new RegExp(f.listPrice)), '350.000.000');
}

async function reachMandate(user: User) {
  await fillLocation(user);
  await next(user);
  await fillCharacteristics(user);
  await next(user);
  await screen.findByLabelText(new RegExp(f.mandateType), {}, WAIT);
}

describe('asistente de alta', () => {
  it('sin property.create muestra el estado sin permiso', async () => {
    backend(undefined, readOnlyMeFixture());
    mountApp('/inmuebles/nuevo');
    expect(await screen.findByText(es.states.forbiddenTitle, {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.next })).not.toBeInTheDocument();
  }, 30_000);

  it('no avanza del paso 1 con campos vacíos y enfoca el primero inválido', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await screen.findByLabelText(new RegExp(f.propertyType), {}, WAIT);
    await next(user);
    expect(screen.getByLabelText(new RegExp(f.propertyType))).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByLabelText(/Matrícula inmobiliaria/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(t.errors.address)).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(f.propertyType))).toHaveFocus();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(t.steps.ubicacion);
  }, 30_000);

  it('muestra la etiqueta de matrícula del país', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    expect(await screen.findByLabelText(/Matrícula inmobiliaria/, {}, WAIT)).toBeInTheDocument();
  }, 30_000);

  it('carga los campos del tipo elegido en el paso 2', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await fillLocation(user);
    await next(user);
    expect(await screen.findByLabelText(/Habitaciones/, {}, WAIT)).toBeRequired();
    expect(screen.getByRole('checkbox', { name: 'Ascensor' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(
      t.steps.caracteristicas,
    );
  }, 60_000);

  it('el paso 2 exige los campos requeridos del tipo', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await fillLocation(user);
    await next(user);
    await screen.findByLabelText(/Habitaciones/, {}, WAIT);
    await next(user);
    expect(screen.getByLabelText(/Habitaciones/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(
      t.steps.caracteristicas,
    );
  }, 60_000);

  it('cambiar el tipo avisa de los atributos descartados', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await fillLocation(user);
    await next(user);
    await user.type(await screen.findByLabelText(/Estrato/, {}, WAIT), '4');
    await user.click(screen.getByRole('button', { name: t.back }));
    await user.selectOptions(await screen.findByLabelText(new RegExp(f.propertyType)), 'lot');
    await next(user);
    await screen.findByLabelText(/Habitaciones/, {}, WAIT);
    expect(await screen.findByRole('status')).toHaveTextContent(/stratum/);
  }, 60_000);

  it('solo ofrece la operación venta', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await reachMandate(user);
    const options = within(screen.getByLabelText(new RegExp(f.operation))).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([f.operations.sale]);
  }, 90_000);

  it('registra y navega a la edición con los duplicados', async () => {
    const { bodies } = backend();
    const { history } = mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await reachMandate(user);
    await fillMandate(user);
    await user.click(screen.getByRole('button', { name: t.submit }));
    await waitFor(
      () => expect(history.location.pathname).toBe(`/inmuebles/${PROPERTY}/editar`),
      WAIT,
    );
    expect(decodeURIComponent(history.location.search)).toContain(DUPLICATE);
    expect(history.location.search).toContain('fotos');
    expect(bodies).toEqual([
      {
        propertyType: 'apartment',
        territorialUnitCode: '05001',
        address: 'Calle 1 # 2-3',
        addressVisibility: 'approximate',
        attributes: { bedrooms: 3 },
        features: [],
        uniqueIdentifier: '50C-1557984',
        listPriceMinor: '35000000000',
        mandate: {
          operation: 'sale',
          type: 'exclusive',
          startDate: '2026-11-01',
          endDate: '2027-05-01',
        },
      },
    ]);
  }, 90_000);

  it('409 property_already_registered enlaza a la ficha existente', async () => {
    backend(() => problem(409, 'property_already_registered', { propertyId: PROPERTY }));
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await reachMandate(user);
    await fillMandate(user);
    await user.click(screen.getByRole('button', { name: t.submit }));
    expect(
      await screen.findByText(es.properties.errors.alreadyRegistered, {}, WAIT),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.existingProperty })).toHaveAttribute(
      'href',
      `/inmuebles/${PROPERTY}`,
    );
  }, 90_000);

  it('422 invalid_attributes vuelve al paso 2 con el campo marcado', async () => {
    backend(() =>
      problem(422, 'invalid_attributes', { issues: [{ path: ['attributes', 'bedrooms'] }] }),
    );
    mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await reachMandate(user);
    await fillMandate(user);
    await user.click(screen.getByRole('button', { name: t.submit }));
    expect(await screen.findByLabelText(/Habitaciones/, {}, WAIT)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByText(es.properties.errors.invalidAttributes)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(
      t.steps.caracteristicas,
    );
  }, 90_000);

  it('pide confirmación al salir con cambios', async () => {
    backend();
    const { history } = mountApp('/inmuebles/nuevo');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Matrícula inmobiliaria/, {}, WAIT), '50C-1');
    await history.push('/');
    expect(await screen.findByRole('dialog', { name: t.leave.title }, WAIT)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.leave.stay }));
    expect(history.location.pathname).toBe('/inmuebles/nuevo');
  }, 30_000);

  it('al volver a un paso posterior sin completar los anteriores regresa al primero', async () => {
    backend();
    const { history } = mountApp('/inmuebles/nuevo?paso=encargo');
    await screen.findByLabelText(new RegExp(f.propertyType), {}, WAIT);
    await waitFor(() => expect(history.location.search).toContain('ubicacion'));
  }, 30_000);
});
