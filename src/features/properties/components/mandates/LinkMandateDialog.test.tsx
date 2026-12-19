import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const detail = propertyDetailFixture();
const ID = detail.id;
const M = es.properties.mandates;
const F = es.properties.form.fields;
const link = es.properties.detail.actions.linkMandate;

function setup({
  linkMandate = true,
  response = () =>
    HttpResponse.json({ mandateId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6d' }, { status: 201 }),
}: { linkMandate?: boolean; response?: () => Response } = {}) {
  const posts: unknown[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(meWithPermissions({ 'property.read': 'network' }))),
    http.get(`*/v1/properties/${ID}`, () =>
      HttpResponse.json(
        propertyDetailFixture({ allowedActions: { ...detail.allowedActions, linkMandate } }),
      ),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.post(`*/v1/properties/${ID}/mandates`, async ({ request }) => {
      posts.push(await request.json());
      return response();
    }),
  );
  return posts;
}
async function mount() {
  mountApp(`/inmuebles/${ID}?tab=mandates`);
  await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
}
async function fill(dialog: ReturnType<typeof within>, start: string, end: string) {
  await userEvent.selectOptions(dialog.getByLabelText(new RegExp(F.mandateType)), 'non_exclusive');
  fireEvent.change(dialog.getByLabelText(new RegExp(F.startDate)), { target: { value: start } });
  fireEvent.change(dialog.getByLabelText(new RegExp(F.endDate)), { target: { value: end } });
}
const submitName = M.link.submit;

describe('vincular encargo', () => {
  it('sin allowedActions.linkMandate no hay botón', async () => {
    setup({ linkMandate: false });
    await mount();
    await screen.findByRole('region', { name: es.properties.detail.sections.mandates });
    expect(screen.queryByRole('button', { name: link })).not.toBeInTheDocument();
  }, 30_000);

  it('envía el encargo sin condiciones privadas y los textos vacíos como null', async () => {
    const posts = setup();
    await mount();
    await userEvent.click(await screen.findByRole('button', { name: link }));
    const dialog = within(await screen.findByRole('dialog'));
    await fill(dialog, '2026-12-01', '2027-06-01');
    await userEvent.type(dialog.getByLabelText(/Instrucciones de visita/i), 'Llamar antes');
    await userEvent.click(dialog.getByRole('button', { name: submitName }));
    await waitFor(() =>
      expect(posts).toEqual([
        {
          operation: 'sale',
          type: 'non_exclusive',
          startDate: '2026-12-01',
          endDate: '2027-06-01',
          visitInstructions: 'Llamar antes',
          memberNotes: null,
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  it('con fin igual o anterior al inicio muestra un error local y no llama', async () => {
    const posts = setup();
    await mount();
    await userEvent.click(await screen.findByRole('button', { name: link }));
    const dialog = within(await screen.findByRole('dialog'));
    await fill(dialog, '2026-12-01', '2026-12-01');
    await userEvent.click(dialog.getByRole('button', { name: submitName }));
    expect(await dialog.findByText(M.errors.endDate)).toBeInTheDocument();
    expect(posts).toEqual([]);
  }, 30_000);

  it('un 409 con mandate_already_active se explica dentro del diálogo', async () => {
    setup({
      response: () =>
        HttpResponse.json(
          { title: 'x', status: 409, code: 'mandate_already_active' },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        ),
    });
    await mount();
    await userEvent.click(await screen.findByRole('button', { name: link }));
    const dialog = within(await screen.findByRole('dialog'));
    await fill(dialog, '2026-12-01', '2027-06-01');
    await userEvent.click(dialog.getByRole('button', { name: submitName }));
    expect(await dialog.findByText(es.properties.errors.mandateActive)).toBeInTheDocument();
  }, 30_000);
});
