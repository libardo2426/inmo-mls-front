import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agentRequestFixture, brokerMeFixture, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.agentRequests;
const R = t.request;
const detail = propertyDetailFixture();
const ID = detail.id;
const ME = brokerMeFixture({
  permissions: { 'property.read': 'network', 'agent_request.create': 'own' },
});

function setup({
  me = ME,
  property = detail,
  create,
}: { me?: typeof ME; property?: object; create?: () => Response } = {}) {
  const posts: unknown[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(property)),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.post('*/v1/agent-requests', async ({ request }) => {
      posts.push(await request.json());
      return (create ?? (() => HttpResponse.json(agentRequestFixture(), { status: 201 })))();
    }),
  );
  return posts;
}
const loaded = () =>
  screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
const opener = () => screen.queryByRole('button', { name: R.open });
async function openDialog() {
  mountApp(`/inmuebles/${ID}`);
  await loaded();
  await userEvent.click(await screen.findByRole('button', { name: R.open }));
  return within(await screen.findByRole('dialog'));
}
const problem = (status: number, code: string) => () =>
  HttpResponse.json(
    { title: 'x', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

describe('botón en la ficha', () => {
  it('aparece con permiso, inmueble activo y sin encargo propio', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(await screen.findByRole('button', { name: R.open })).toBeVisible();
  }, 30_000);

  it('no aparece sin agent_request.create', async () => {
    setup({ me: brokerMeFixture({ permissions: { 'property.read': 'network' } }) });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(opener()).not.toBeInTheDocument();
  }, 30_000);

  it('no aparece con un encargo propio vigente', async () => {
    const base = detail.mandates[0] as object;
    setup({
      property: propertyDetailFixture({ mandates: [{ ...base, mine: true, active: true }] }),
    });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(opener()).not.toBeInTheDocument();
  }, 30_000);

  it('no aparece con el inmueble en borrador', async () => {
    setup({ property: propertyDetailFixture({ status: 'draft' }) });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(opener()).not.toBeInTheDocument();
  }, 30_000);
});

describe('diálogo de solicitud', () => {
  it('información envía el mensaje sin fecha', async () => {
    const posts = setup();
    const dialog = await openDialog();
    await userEvent.type(
      dialog.getByRole('textbox', { name: R.message }),
      '  ¿Sigue disponible?  ',
    );
    await userEvent.click(dialog.getByRole('button', { name: R.submit }));
    await waitFor(() =>
      expect(posts).toEqual([
        { propertyId: ID, kind: 'information', message: '¿Sigue disponible?' },
      ]),
    );
    expect(await screen.findByRole('link', { name: R.viewSent })).toHaveAttribute(
      'href',
      '/solicitudes?bandeja=enviadas',
    );
  }, 30_000);

  it('visita con fecha la envía en ISO', async () => {
    const posts = setup();
    const dialog = await openDialog();
    await userEvent.selectOptions(dialog.getByLabelText(R.kind), 'visit');
    fireEvent.change(dialog.getByLabelText(/Fecha y hora propuestas/), {
      target: { value: '2099-01-01T10:00' },
    });
    await userEvent.type(dialog.getByRole('textbox', { name: R.message }), 'Quiero verlo');
    await userEvent.click(dialog.getByRole('button', { name: R.submit }));
    await waitFor(() =>
      expect(posts).toEqual([
        {
          propertyId: ID,
          kind: 'visit',
          message: 'Quiero verlo',
          proposedVisitAt: new Date('2099-01-01T10:00').toISOString(),
        },
      ]),
    );
  }, 30_000);

  it('volver a Información descarta la fecha escrita', async () => {
    const posts = setup();
    const dialog = await openDialog();
    await userEvent.selectOptions(dialog.getByLabelText(R.kind), 'visit');
    fireEvent.change(dialog.getByLabelText(/Fecha y hora propuestas/), {
      target: { value: '2099-01-01T10:00' },
    });
    await userEvent.selectOptions(dialog.getByLabelText(R.kind), 'information');
    await userEvent.type(dialog.getByRole('textbox', { name: R.message }), 'Hola');
    await userEvent.click(dialog.getByRole('button', { name: R.submit }));
    await waitFor(() =>
      expect(posts).toEqual([{ propertyId: ID, kind: 'information', message: 'Hola' }]),
    );
  }, 30_000);

  it('una fecha pasada da error y no envía', async () => {
    const posts = setup();
    const dialog = await openDialog();
    await userEvent.selectOptions(dialog.getByLabelText(R.kind), 'visit');
    fireEvent.change(dialog.getByLabelText(/Fecha y hora propuestas/), {
      target: { value: '2020-01-01T10:00' },
    });
    await userEvent.type(dialog.getByRole('textbox', { name: R.message }), 'Hola');
    await userEvent.click(dialog.getByRole('button', { name: R.submit }));
    expect(await dialog.findByText(R.pastVisit)).toBeInTheDocument();
    expect(posts).toEqual([]);
  }, 30_000);

  it('duplicate_open_request explica el caso y enlaza a Enviadas', async () => {
    setup({ create: problem(409, 'duplicate_open_request') });
    const dialog = await openDialog();
    await userEvent.type(dialog.getByRole('textbox', { name: R.message }), 'Hola');
    await userEvent.click(dialog.getByRole('button', { name: R.submit }));
    expect(await dialog.findByText(t.errors.duplicateOpen)).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: R.viewSent })).toHaveAttribute(
      'href',
      '/solicitudes?bandeja=enviadas',
    );
  }, 30_000);
});
