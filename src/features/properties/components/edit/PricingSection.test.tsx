import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';
import { meFixture, propertyDetailFixture } from '@/test/fixtures';
import { validConfig } from '@/test/mount';
import { server } from '@/test/server';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { PricingSection } from './PricingSection';

const t = es.properties.pricing;
const origin = 'http://localhost:3000';
const config = loadConfig({ __APP_CONFIG__: validConfig });
const client = createHttpClient({ config, origin });
const ID = propertyDetailFixture().id;

function property(
  allowed: { setListPrice?: boolean; setOfferedCommission?: boolean },
  overrides: Record<string, unknown> = {},
) {
  const base = propertyDetailFixture();
  return propertyDetailFixture({
    allowedActions: {
      ...base.allowedActions,
      setListPrice: { sale: allowed.setListPrice ?? false, lease: false },
      setOfferedCommission: { sale: allowed.setOfferedCommission ?? false, lease: false },
    },
    ...overrides,
  }) as unknown as PropertyDetail;
}

function setup(
  detail: PropertyDetail,
  respond: () => Response = () => new HttpResponse(null, { status: 204 }),
) {
  const calls: { path: string; body: unknown }[] = [];
  const handler = (path: string) =>
    http.put(`${origin}/v1/properties/${ID}/${path}`, async ({ request }) => {
      calls.push({ path, body: await request.json() });
      return respond();
    });
  server.use(
    handler('list-prices/sale'),
    handler('offered-commissions/sale'),
    http.get(`${origin}/v1/properties/${ID}`, () => HttpResponse.json(detail)),
  );
  render(
    <Providers config={config} queryClient={createQueryClient()} http={client}>
      <PermissionsProvider me={meFixture()}>
        <PricingSection property={detail} />
      </PermissionsProvider>
    </Providers>,
  );
  return { calls, user: userEvent.setup() };
}

describe('PricingSection', () => {
  it('guarda el precio en amountMinor', async () => {
    const { calls, user } = setup(property({ setListPrice: true }));
    const price = screen.getByLabelText(t.listPrice);
    expect(price).toHaveValue('350.000.000');
    await user.clear(price);
    await user.type(price, '420.000.000,50');
    await user.click(screen.getByRole('button', { name: t.saveListPrice }));
    expect(await screen.findByText(t.saved)).toBeInTheDocument();
    expect(calls).toEqual([{ path: 'list-prices/sale', body: { amountMinor: '42000000050' } }]);
  });

  it('guarda comisión porcentual { kind: percentage, percentage }', async () => {
    const { calls, user } = setup(property({ setOfferedCommission: true }));
    await user.selectOptions(screen.getByLabelText(t.commissionKind), 'percentage');
    await user.type(screen.getByLabelText(t.percentage), '3,5');
    await user.click(screen.getByRole('button', { name: t.saveCommission }));
    expect(await screen.findByText(t.saved)).toBeInTheDocument();
    expect(calls).toEqual([
      { path: 'offered-commissions/sale', body: { kind: 'percentage', percentage: '3.5' } },
    ]);
  });

  it('guarda comisión fija { kind: fixed, amountMinor }', async () => {
    const { calls, user } = setup(property({ setOfferedCommission: true }));
    await user.selectOptions(screen.getByLabelText(t.commissionKind), 'fixed');
    await user.type(screen.getByLabelText(t.fixedAmount), '1.500.000');
    await user.click(screen.getByRole('button', { name: t.saveCommission }));
    expect(await screen.findByText(t.saved)).toBeInTheDocument();
    expect(calls).toEqual([
      { path: 'offered-commissions/sale', body: { kind: 'fixed', amountMinor: '150000000' } },
    ]);
  });

  it('parte de la comisión que ya tiene la ficha', () => {
    setup(
      property(
        { setOfferedCommission: true },
        {
          offeredCommissions: [
            {
              operation: 'sale',
              commission: { kind: 'percentage', basisPoints: 300, percentage: '3' },
            },
          ],
        },
      ),
    );
    expect(screen.getByLabelText(t.commissionKind)).toHaveValue('percentage');
    expect(screen.getByLabelText(t.percentage)).toHaveValue('3');
  });

  it('sin setListPrice muestra el precio sin control de edición', () => {
    setup(property({ setOfferedCommission: true }));
    expect(screen.queryByLabelText(t.listPrice)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.saveListPrice })).not.toBeInTheDocument();
    expect(screen.getByText(/350\.000\.000,00/)).toBeInTheDocument();
  });

  it('sin setOfferedCommission no hay controles de comisión', () => {
    setup(property({ setListPrice: true }));
    expect(screen.queryByLabelText(t.commissionKind)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t.saveCommission })).not.toBeInTheDocument();
  });

  it('rechaza un porcentaje mayor a 100 sin llamar al servidor', async () => {
    const { calls, user } = setup(property({ setOfferedCommission: true }));
    await user.selectOptions(screen.getByLabelText(t.commissionKind), 'percentage');
    await user.type(screen.getByLabelText(t.percentage), '101');
    await user.click(screen.getByRole('button', { name: t.saveCommission }));
    expect(screen.getByLabelText(t.percentage)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(t.invalidPercent)).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('rechaza un precio inválido y muestra el error del servidor', async () => {
    const { calls, user } = setup(property({ setListPrice: true }), () =>
      HttpResponse.json(
        { title: 'x', status: 403, code: 'not_property_editor' },
        { status: 403, headers: { 'content-type': 'application/problem+json' } },
      ),
    );
    const price = screen.getByLabelText(t.listPrice);
    await user.clear(price);
    await user.type(price, 'abc');
    await user.click(screen.getByRole('button', { name: t.saveListPrice }));
    expect(screen.getByText(t.invalidAmount)).toBeInTheDocument();
    expect(calls).toEqual([]);
    await user.clear(price);
    await user.type(price, '1.000');
    await user.click(screen.getByRole('button', { name: t.saveListPrice }));
    await waitFor(() =>
      expect(screen.getByText(es.properties.errors.notEditor)).toBeInTheDocument(),
    );
  });
});
