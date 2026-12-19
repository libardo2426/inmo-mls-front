import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const detail = propertyDetailFixture();
const ID = detail.id;
const first = detail.mandates[0] as unknown as { id: string; allowedActions: object };
const M = es.properties.mandates.privateTerms;
const F = es.properties.form.fields;
const terms = {
  currency: 'COP',
  netPrice: { amountMinor: '150000000', currency: 'COP' },
  minPrice: null,
  commission: { kind: 'percent', value: '2.5' },
  ownerContact: { name: 'Dueña Demo', phone: '3001234567' },
};
const mandate = (over: Record<string, unknown>, flag: boolean) => ({
  ...first,
  ...over,
  allowedActions: { ...first.allowedActions, updatePrivateTerms: flag },
});

function setup(mandates: unknown[]) {
  const patches: unknown[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(meWithPermissions({ 'property.read': 'network' }))),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(propertyDetailFixture({ mandates }))),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.patch(`*/v1/mandates/${first.id}/private-terms`, async ({ request }) => {
      patches.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return patches;
}
async function mount() {
  mountApp(`/inmuebles/${ID}?tab=mandates`);
  await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
  await screen.findByRole('region', { name: es.properties.detail.sections.mandates });
}
const edit = () => screen.queryByRole('button', { name: new RegExp(`^${M.edit}`) });
const add = () => screen.queryByRole('button', { name: new RegExp(`^${M.add}`) });

describe('condiciones privadas', () => {
  it('con condiciones y flag en false se ven pero no se editan', async () => {
    setup([mandate({ privateTerms: terms }, false)]);
    await mount();
    expect(screen.getByText(es.properties.detail.notes.privateTerms)).toBeInTheDocument();
    expect(edit()).not.toBeInTheDocument();
    expect(add()).not.toBeInTheDocument();
  }, 30_000);

  it('sin condiciones y flag en true ofrece agregarlas, con campos vacíos', async () => {
    setup([mandate({}, true)]);
    await mount();
    expect(edit()).not.toBeInTheDocument();
    await userEvent.click(add() as HTMLElement);
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByLabelText(new RegExp(F.netPrice.split(' (')[0] ?? ''))).toHaveValue('');
    expect(dialog.getByLabelText(new RegExp(F.ownerName))).toHaveValue('');
  }, 30_000);

  it('con condiciones y flag en true edita y guarda con PATCH', async () => {
    const patches = setup([mandate({ privateTerms: terms }, true)]);
    await mount();
    await userEvent.click(edit() as HTMLElement);
    const dialog = within(await screen.findByRole('dialog'));
    const net = dialog.getByLabelText(new RegExp(F.netPrice.split(' (')[0] ?? ''));
    expect(net).toHaveValue('1.500.000');
    await userEvent.clear(net);
    await userEvent.type(net, '2.000.000');
    await userEvent.click(dialog.getByRole('button', { name: M.submit }));
    await waitFor(() =>
      expect(patches).toEqual([
        {
          netPriceMinor: '200000000',
          minPriceMinor: null,
          commission: { kind: 'percent', value: '2.5' },
          ownerContact: { name: 'Dueña Demo', phone: '3001234567' },
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  it('un importe inválido muestra el error del campo y no llama', async () => {
    const patches = setup([mandate({}, true)]);
    await mount();
    await userEvent.click(add() as HTMLElement);
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText(new RegExp(F.minPrice.split(' (')[0] ?? '')), 'abc');
    await userEvent.click(dialog.getByRole('button', { name: M.submit }));
    expect(await dialog.findByText(es.properties.form.errors.minPrice)).toBeInTheDocument();
    expect(patches).toEqual([]);
  }, 30_000);
});
