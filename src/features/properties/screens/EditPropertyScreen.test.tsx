import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  brokerMeFixture,
  propertyDefinitionsFixture,
  propertyDetailFixture,
  propertyTypesFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.properties.edit;
const detail = propertyDetailFixture();
const ID = detail.id;
const DUPLICATE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a62';
const BROKER = brokerMeFixture({ permissions: { 'property.read': 'network' } });
const WAIT = { timeout: 20_000 };
const actions = (overrides: Record<string, unknown>) => ({
  ...detail.allowedActions,
  ...overrides,
});

const problem = (status: number, code: string, details?: object) =>
  HttpResponse.json(
    { title: 'Falló', status, code, ...(details ? { details } : {}) },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

function backend(
  allowedActions: Record<string, unknown> = { update: true },
  patch: () => Response | Promise<Response> = () => new HttpResponse(null, { status: 204 }),
) {
  const bodies: unknown[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(BROKER)),
    http.get(`*/v1/properties/${ID}`, () =>
      HttpResponse.json(propertyDetailFixture({ allowedActions: actions(allowedActions) })),
    ),
    http.get('*/v1/property-types', () => HttpResponse.json(propertyTypesFixture())),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json(propertyDefinitionsFixture()),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.patch(`*/v1/properties/${ID}`, async ({ request }) => {
      bodies.push(await request.json());
      return patch();
    }),
  );
  return { bodies };
}

const url = (search = '') => `/inmuebles/${ID}/editar${search}`;
const dupSearch = `?seccion=datos&duplicados=${encodeURIComponent(JSON.stringify([DUPLICATE]))}`;
const heading = () =>
  screen.findByRole('heading', { level: 1, name: t.title('50C-1557984') }, WAIT);

describe('edición: permisos y secciones', () => {
  it('sin acciones de edición muestra el estado sin permiso', async () => {
    backend({});
    mountApp(url());
    expect(await screen.findByText(es.states.forbiddenTitle, {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  }, 30_000);

  it('solo muestra las secciones permitidas', async () => {
    backend({ update: true, manageMedia: true });
    mountApp(url());
    await heading();
    expect(screen.getByRole('tab', { name: t.sections.datos })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: t.sections.fotos })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: t.sections.precios })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: t.sections.documentos })).not.toBeInTheDocument();
  }, 30_000);

  it('la pestaña Fotos muestra el contador para publicar', async () => {
    backend({ manageMedia: true });
    mountApp(url('?seccion=fotos'));
    expect(
      await screen.findByText(es.properties.media.counter(0, 6), {}, WAIT),
    ).toBeInTheDocument();
  }, 30_000);

  it('una sección no permitida en la URL abre la primera permitida', async () => {
    backend({ update: true });
    mountApp(url('?seccion=fotos'));
    await heading();
    expect(screen.getByRole('tab', { name: t.sections.datos, selected: true })).toBeInTheDocument();
  }, 30_000);
});

describe('edición: aviso de duplicados', () => {
  it('muestra los duplicados y al descartarlos limpia la URL', async () => {
    backend();
    const { history } = mountApp(url(dupSearch));
    await heading();
    const link = await screen.findByRole('link', { name: t.duplicates.view(1) });
    expect(link).toHaveAttribute('href', `/inmuebles/${DUPLICATE}`);
    await userEvent.click(screen.getByRole('button', { name: t.duplicates.dismiss }));
    await waitFor(() => expect(history.location.search).not.toContain('duplicados'));
    expect(screen.queryByRole('link', { name: t.duplicates.view(1) })).not.toBeInTheDocument();
  }, 30_000);

  it('recargar con duplicados en la URL los vuelve a mostrar', async () => {
    backend();
    mountApp(url(dupSearch));
    expect(
      await screen.findByRole('link', { name: t.duplicates.view(1) }, WAIT),
    ).toBeInTheDocument();
  }, 30_000);
});

describe('edición: sección Datos', () => {
  it('la matrícula se muestra pero no es editable', async () => {
    backend();
    mountApp(url());
    const identifier = await screen.findByLabelText(/Matrícula inmobiliaria/, {}, WAIT);
    expect(identifier).toHaveValue('50C-1557984');
    expect(identifier).toHaveAttribute('readonly');
  }, 30_000);

  it('Guardar está deshabilitado sin cambios', async () => {
    backend();
    mountApp(url());
    await heading();
    expect(await screen.findByRole('button', { name: t.save })).toBeDisabled();
  }, 30_000);

  it('envía solo lo cambiado con PATCH y confirma', async () => {
    const { bodies } = backend();
    mountApp(url());
    const user = userEvent.setup();
    const address = await screen.findByLabelText(/^Dirección( \*)?$/, {}, WAIT);
    await user.clear(address);
    await user.type(address, 'Carrera 5 # 6-7');
    await user.click(screen.getByRole('button', { name: t.save }));
    expect(await screen.findByText(t.saved, {}, WAIT)).toBeInTheDocument();
    expect(bodies).toEqual([{ address: 'Carrera 5 # 6-7' }]);
    expect(screen.getByRole('button', { name: t.save })).toBeDisabled();
  }, 30_000);

  it('envía attributes completos al cambiar uno', async () => {
    const { bodies } = backend();
    mountApp(url());
    const user = userEvent.setup();
    const bedrooms = await screen.findByLabelText(/Habitaciones/, {}, WAIT);
    await user.clear(bedrooms);
    await user.type(bedrooms, '4');
    await user.click(screen.getByRole('button', { name: t.save }));
    await screen.findByText(t.saved, {}, WAIT);
    expect(bodies).toEqual([{ attributes: { bedrooms: 4, parking: true } }]);
  }, 30_000);

  it('cambiar el tipo no deja guardar mientras no lleguen las definiciones del tipo nuevo', async () => {
    const { bodies } = backend();
    server.use(http.get('*/v1/property-types/lot/definitions', () => problem(500, 'internal')));
    mountApp(url());
    const user = userEvent.setup();
    const type = await screen.findByLabelText(
      new RegExp(es.properties.form.fields.propertyType),
      {},
      WAIT,
    );
    await user.selectOptions(type, 'lot');
    const save = screen.getByRole('button', { name: t.save });
    await waitFor(() => expect(save).toBeDisabled(), WAIT);
    await user.click(save);
    expect(bodies).toEqual([]);
  }, 30_000);

  it('cambiar de pestaña no pierde lo escrito sin guardar', async () => {
    backend({ update: true, setListPrice: { sale: true, lease: false } });
    mountApp(url());
    const user = userEvent.setup();
    const address = await screen.findByLabelText(/^Dirección( \*)?$/, {}, WAIT);
    await user.clear(address);
    await user.type(address, 'Carrera 5 # 6-7');
    await user.click(screen.getByRole('tab', { name: t.sections.precios }));
    await user.click(screen.getByRole('tab', { name: t.sections.datos }));
    expect(screen.getByLabelText(/^Dirección( \*)?$/)).toHaveValue('Carrera 5 # 6-7');
  }, 30_000);

  it('no envía si un campo requerido quedó vacío y lo marca', async () => {
    const { bodies } = backend();
    mountApp(url());
    const user = userEvent.setup();
    const bedrooms = await screen.findByLabelText(/Habitaciones/, {}, WAIT);
    await user.clear(bedrooms);
    await user.click(screen.getByRole('button', { name: t.save }));
    expect(bedrooms).toHaveAttribute('aria-invalid', 'true');
    expect(bodies).toEqual([]);
  }, 30_000);

  it('muestra el error 422 en el campo y el mensaje', async () => {
    backend({ update: true }, () =>
      problem(422, 'invalid_attributes', { issues: [{ path: ['attributes', 'bedrooms'] }] }),
    );
    mountApp(url());
    const user = userEvent.setup();
    const bedrooms = await screen.findByLabelText(/Habitaciones/, {}, WAIT);
    await user.clear(bedrooms);
    await user.type(bedrooms, '9');
    await user.click(screen.getByRole('button', { name: t.save }));
    expect(
      await screen.findByText(es.properties.errors.invalidAttributes, {}, WAIT),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Habitaciones/)).toHaveAttribute('aria-invalid', 'true');
  }, 30_000);
});
