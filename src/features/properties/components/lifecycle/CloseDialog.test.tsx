import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencySummaryFixture, meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const detail = propertyDetailFixture();
const ID = detail.id;
const AGENCY = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';
const L = es.properties.lifecycle;
const C = L.close;
const closable = propertyDetailFixture({
  allowedActions: { ...detail.allowedActions, close: { sale: true, lease: false } },
});

function setup({
  permissions = { 'property.read': 'network', 'agency.list': 'network' } as Record<string, string>,
  agencies = () =>
    HttpResponse.json({
      items: [
        agencySummaryFixture({ id: AGENCY, tradeName: 'Inmobiliaria Aurora', status: 'active' }),
        agencySummaryFixture({
          id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a99',
          tradeName: 'Inmobiliaria Boreal',
          status: 'active',
        }),
        agencySummaryFixture({
          id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a98',
          tradeName: 'Inmobiliaria Suspendida',
          status: 'suspended',
        }),
      ],
      nextCursor: null,
    }),
}: { permissions?: Record<string, string>; agencies?: () => Response } = {}) {
  const requests = { agencies: 0, closes: [] as unknown[] };
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(meWithPermissions(permissions as never))),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(closable)),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/v1/agencies', () => {
      requests.agencies += 1;
      return agencies();
    }),
    http.post(`*/v1/properties/${ID}/close`, async ({ request }) => {
      requests.closes.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return requests;
}

async function openDialog() {
  mountApp(`/inmuebles/${ID}`);
  await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
  await userEvent.click(
    await screen.findByRole('button', { name: es.properties.detail.actions.close }),
  );
  return screen.findByRole('dialog');
}

describe('cerrar el inmueble', () => {
  it('envía precio, fecha y colaboradora elegida por búsqueda', async () => {
    const requests = setup();
    const dialog = within(await openDialog());
    expect(dialog.getByText(L.descriptions.close)).toBeInTheDocument();
    await userEvent.type(dialog.getByLabelText(new RegExp(C.price)), '350.000.000');
    fireEvent.change(dialog.getByLabelText(new RegExp(C.closedOn)), {
      target: { value: '2026-12-01' },
    });
    await userEvent.click(dialog.getByRole('button', { name: new RegExp(C.collaborator) }));
    await userEvent.type(await screen.findByPlaceholderText(C.search), 'Aurora');
    expect(screen.queryByText('Inmobiliaria Boreal')).not.toBeInTheDocument();
    expect(screen.queryByText('Inmobiliaria Suspendida')).not.toBeInTheDocument();
    await userEvent.click(await screen.findByText('Inmobiliaria Aurora'));
    await userEvent.click(dialog.getByRole('button', { name: es.properties.detail.actions.close }));
    await waitFor(() =>
      expect(requests.closes).toEqual([
        {
          operation: 'sale',
          priceMinor: '35000000000',
          closedOn: '2026-12-01',
          collaboratorAgencyId: AGENCY,
        },
      ]),
    );
  }, 30_000);

  it('con campos vacíos muestra un mensaje por campo y no llama', async () => {
    const requests = setup();
    const dialog = within(await openDialog());
    const submit = dialog.getByRole('button', { name: es.properties.detail.actions.close });
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);
    expect(await dialog.findByText(C.errors.price)).toBeInTheDocument();
    expect(dialog.getByText(C.errors.closedOn)).toBeInTheDocument();
    expect(dialog.getByText(C.errors.collaborator)).toBeInTheDocument();
    expect(requests.closes).toEqual([]);
  }, 30_000);

  it('sin agency.list avisa, bloquea el envío y no pide agencias', async () => {
    const requests = setup({ permissions: { 'property.read': 'network' } });
    const dialog = within(await openDialog());
    expect(dialog.getByText(C.noDirectory)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: es.properties.detail.actions.close })).toBeDisabled();
    expect(requests.agencies).toBe(0);
  }, 30_000);

  it('si el directorio falla avisa y bloquea el envío', async () => {
    setup({ agencies: () => new HttpResponse(null, { status: 500 }) });
    const dialog = within(await openDialog());
    expect(await dialog.findByText(C.directoryError, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: es.properties.detail.actions.close })).toBeDisabled();
  }, 30_000);
});
