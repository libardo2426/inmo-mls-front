import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const READER = meWithPermissions({ 'property.read': 'network' });
const detail = propertyDetailFixture();
const ID = detail.id;
const L = es.properties.lifecycle;
const A = es.properties.detail.actions;
const sale = { sale: true, lease: false };

const withActions = (actions: Record<string, unknown>) =>
  propertyDetailFixture({ allowedActions: { ...detail.allowedActions, ...actions } });

function setup(property = detail) {
  const gets: number[] = [];
  const posts: Array<{ path: string; body: unknown }> = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(READER)),
    http.get(`*/v1/properties/${ID}`, () => {
      gets.push(1);
      return HttpResponse.json(property);
    }),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
  );
  const respond = (action: string, response: () => Response) =>
    server.use(
      http.post(`*/v1/properties/${ID}/${action}`, async ({ request }) => {
        posts.push({ path: action, body: await request.json() });
        return response();
      }),
    );
  return { gets, posts, respond };
}
const loaded = () =>
  screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
const problem = (status: number, code: string) =>
  HttpResponse.json(
    { title: 'Falló', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

describe('panel de ciclo de vida', () => {
  it('sin acciones permitidas no hay botones de ciclo de vida', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    for (const name of [A.publish, A.suspend, A.resume, A.reserve, A.cancelReservation]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByText(A.soon)).not.toBeInTheDocument();
  }, 30_000);

  it('publicar no pide confirmación, envía la operación y vuelve a pedir la ficha', async () => {
    const { gets, posts, respond } = setup(withActions({ publish: sale }));
    respond('publish', () => new HttpResponse(null, { status: 204 }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const before = gets.length;
    await userEvent.click(await screen.findByRole('button', { name: A.publish }));
    await waitFor(() => expect(posts).toEqual([{ path: 'publish', body: { operation: 'sale' } }]));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(gets.length).toBeGreaterThan(before));
  }, 30_000);

  it('si publicar falla muestra el error en español y el botón queda activo', async () => {
    const { respond } = setup(withActions({ publish: sale }));
    respond('publish', () => problem(422, 'whatever'));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    await userEvent.click(await screen.findByRole('button', { name: A.publish }));
    expect(await screen.findByRole('alert')).toHaveTextContent(es.properties.errors.validation);
    expect(screen.getByRole('button', { name: A.publish })).toBeEnabled();
  }, 30_000);

  it('pausar pide confirmación: cancelar no llama, confirmar sí', async () => {
    const { posts, respond } = setup(withActions({ suspend: sale }));
    respond('suspend', () => new HttpResponse(null, { status: 204 }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    await userEvent.click(await screen.findByRole('button', { name: A.suspend }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(L.descriptions.suspend);
    await userEvent.click(screen.getByRole('button', { name: L.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(posts).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: A.suspend }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: A.suspend }),
    );
    await waitFor(() => expect(posts).toEqual([{ path: 'suspend', body: { operation: 'sale' } }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  it('si reservar falla con un 409 sin código conocido el diálogo sigue abierto con el mensaje', async () => {
    const { respond } = setup(withActions({ reserve: sale }));
    respond('reserve', () => problem(409, 'x'));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    await userEvent.click(await screen.findByRole('button', { name: A.reserve }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: A.reserve }));
    expect(await screen.findByText(es.properties.errors.generic)).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
  }, 30_000);

  it('una acción solo permitida para arriendo no aparece', async () => {
    setup(withActions({ resume: { sale: false, lease: true } }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.queryByRole('button', { name: A.resume })).not.toBeInTheDocument();
  }, 30_000);
});
