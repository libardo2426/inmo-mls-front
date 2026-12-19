import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const detail = propertyDetailFixture();
const ID = detail.id;
const t = es.properties.detail;
const READER = meWithPermissions({ 'property.read': 'network' });

function setup(overrides: Record<string, unknown> = {}) {
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(READER)),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(propertyDetailFixture(overrides))),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
  );
}
const open = async () => {
  mountApp(`/inmuebles/${ID}?tab=mandates`);
  await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
  return screen.findByRole('region', { name: t.sections.mandates });
};
const terms = (over: Record<string, unknown> = {}) => ({
  currency: 'COP',
  netPrice: { amountMinor: '150000000', currency: 'COP' },
  minPrice: null,
  commission: { kind: 'percent', value: '2.5' },
  ownerContact: { name: 'Dueña Demo', phone: '3001234567' },
  ...over,
});

describe('pestaña de encargos', () => {
  it('muestra una tarjeta por encargo con agencia, tipo, vigencia y notas', async () => {
    setup();
    const mandates = within(await open());
    const card = within(mandates.getByRole('article'));
    expect(card.getByText(/Inmobiliaria Demo/)).toBeInTheDocument();
    expect(card.getByText(t.mandates.types.exclusive)).toBeInTheDocument();
    expect(card.getByText(t.mandates.status.active)).toBeInTheDocument();
    expect(card.getByText(/2026/)).toBeInTheDocument();
    expect(card.getByText('Llamar antes')).toBeInTheDocument();
    expect(card.getByText('Nota interna')).toBeInTheDocument();
  }, 30_000);

  it('sin encargos muestra el estado vacío', async () => {
    setup({ mandates: [] });
    expect(within(await open()).getByText(t.mandates.empty)).toBeVisible();
  }, 30_000);

  it('sin privateTerms no sale el título de condiciones privadas', async () => {
    setup();
    expect(within(await open()).queryByText(t.notes.privateTerms)).not.toBeInTheDocument();
  }, 30_000);

  it('con privateTerms se ven el precio neto y el contacto', async () => {
    setup({ mandates: [{ ...detail.mandates[0], privateTerms: terms() }] });
    const mandates = within(await open());
    expect(mandates.getByText(t.notes.privateTerms)).toBeInTheDocument();
    expect(mandates.getByText(/1\.500\.000,00/)).toBeInTheDocument();
    expect(mandates.getByText(/Dueña Demo/)).toBeInTheDocument();
  }, 30_000);

  it.each([
    ['porcentaje', { kind: 'percent', value: '3.5' }, /3,5\s%/],
    ['valor fijo', { kind: 'amount', value: '1500000.50' }, /1\.500\.000,50/],
  ])(
    'la comisión en %s usa el locale de la sesión',
    async (_, commission, expected) => {
      setup({
        mandates: [
          {
            ...detail.mandates[0],
            privateTerms: terms({ netPrice: null, ownerContact: null, commission }),
          },
        ],
      });
      expect(await open()).toHaveTextContent(expected);
    },
    30_000,
  );
});
