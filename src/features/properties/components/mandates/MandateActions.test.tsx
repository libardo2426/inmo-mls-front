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
const first = detail.mandates[0] as unknown as { id: string; allowedActions: object };
const MID = first.id;
const M = es.properties.mandates;
const mandate = (over: Record<string, unknown>) => ({
  ...first,
  ...over,
  allowedActions: {
    ...first.allowedActions,
    ...((over.allowedActions as object | undefined) ?? {}),
  },
});

function setup(
  mandates: unknown[],
  { extend, terminate }: { extend?: () => Response; terminate?: () => Response } = {},
) {
  const calls: Array<{ path: string; body: unknown }> = [];
  const record =
    (path: string, response: () => Response) =>
    async ({ request }: { request: Request }) => {
      const text = await request.text();
      calls.push({ path, body: text ? JSON.parse(text) : undefined });
      return response();
    };
  const noContent = () => new HttpResponse(null, { status: 204 });
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(meWithPermissions({ 'property.read': 'network' }))),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(propertyDetailFixture({ mandates }))),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.post(`*/v1/mandates/${MID}/extend`, record('extend', extend ?? noContent)),
    http.post(`*/v1/mandates/${MID}/terminate`, record('terminate', terminate ?? noContent)),
  );
  return calls;
}
async function mount() {
  mountApp(`/inmuebles/${ID}?tab=mandates`);
  await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
  await screen.findByRole('region', { name: es.properties.detail.sections.mandates });
}
const must = <T,>(value: T | null): T => {
  if (value === null) throw new Error('el elemento debía existir');
  return value;
};
const extendButton = () =>
  screen.queryByRole('button', { name: new RegExp(`^${M.extend.action}`) });
const terminateButton = () =>
  screen.queryByRole('button', { name: new RegExp(`^${M.terminate.action}`) });

describe('prorrogar', () => {
  it('solo se ofrece en un encargo vigente y propio', async () => {
    setup([mandate({ mine: false, active: true })]);
    await mount();
    expect(extendButton()).not.toBeInTheDocument();
  }, 30_000);

  it('con encargo propio y vigente aparece', async () => {
    setup([mandate({ mine: true, active: true })]);
    await mount();
    expect(extendButton()).toBeInTheDocument();
  }, 30_000);

  it('una fecha igual a la de fin actual da error local y no llama', async () => {
    const calls = setup([mandate({ mine: true, active: true })]);
    await mount();
    await userEvent.click(must(extendButton()));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(new RegExp(M.extend.endDate)), {
      target: { value: '2027-04-01' },
    });
    await userEvent.click(dialog.getByRole('button', { name: M.extend.submit }));
    expect(await dialog.findByText(M.errors.extendDate)).toBeInTheDocument();
    expect(calls).toEqual([]);
  }, 30_000);

  it('una fecha posterior llama a extend con la nueva fecha', async () => {
    const calls = setup([mandate({ mine: true, active: true })]);
    await mount();
    await userEvent.click(must(extendButton()));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(new RegExp(M.extend.endDate)), {
      target: { value: '2027-06-01' },
    });
    await userEvent.click(dialog.getByRole('button', { name: M.extend.submit }));
    await waitFor(() =>
      expect(calls).toEqual([{ path: 'extend', body: { endDate: '2027-06-01' } }]),
    );
  }, 30_000);

  it('un 403 se explica en el diálogo', async () => {
    setup([mandate({ mine: true, active: true })], {
      extend: () =>
        HttpResponse.json(
          { title: 'x', status: 403, code: 'nope' },
          { status: 403, headers: { 'content-type': 'application/problem+json' } },
        ),
    });
    await mount();
    await userEvent.click(must(extendButton()));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText(new RegExp(M.extend.endDate)), {
      target: { value: '2027-06-01' },
    });
    await userEvent.click(dialog.getByRole('button', { name: M.extend.submit }));
    expect(await dialog.findByText(es.properties.errors.forbidden)).toBeInTheDocument();
  }, 30_000);
});

describe('terminar', () => {
  it('sin allowedActions.terminate no hay botón', async () => {
    setup([mandate({ mine: true, active: true })]);
    await mount();
    expect(terminateButton()).not.toBeInTheDocument();
  }, 30_000);

  it('el admin del MLS (terminate sin mine) termina pero no prorroga', async () => {
    setup([mandate({ mine: false, active: true, allowedActions: { terminate: true } })]);
    await mount();
    expect(terminateButton()).toBeInTheDocument();
    expect(extendButton()).not.toBeInTheDocument();
  }, 30_000);

  it('pide confirmación fuerte: cancelar no llama, confirmar sí', async () => {
    const calls = setup([
      mandate({ mine: true, active: true, allowedActions: { terminate: true } }),
    ]);
    await mount();
    await userEvent.click(must(terminateButton()));
    let dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(M.terminate.description)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: M.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls).toEqual([]);
    await userEvent.click(must(terminateButton()));
    dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: M.terminate.submit }));
    await waitFor(() => expect(calls).toEqual([{ path: 'terminate', body: undefined }]));
  }, 30_000);
});
