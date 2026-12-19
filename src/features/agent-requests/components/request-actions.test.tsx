import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agentRequestFixture, agentRequestPageFixture, brokerMeFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const t = es.agentRequests;
const ID = agentRequestFixture().id;
const FULL = {
  'agent_request.create': 'own',
  'agent_request.read_sent': 'agency',
  'agent_request.close_sent': 'agency',
  'agent_request.read_received': 'agency',
  'agent_request.handle_received': 'agency',
} as const;
const BROKER = brokerMeFixture({ permissions: FULL });
const AGENT = brokerMeFixture({
  permissions: {
    'agent_request.create': 'own',
    'agent_request.read_sent': 'own',
    'agent_request.close_sent': 'own',
    'agent_request.read_received': 'agency',
    'agent_request.handle_received': 'agency',
  },
});

type Calls = { lists: number; posts: Array<{ path: string; body: unknown }> };
function setup(
  me: typeof BROKER,
  {
    received = [agentRequestFixture()],
    sent = [agentRequestFixture()],
    answer,
    close,
  }: {
    received?: object[];
    sent?: object[];
    answer?: () => Response;
    close?: () => Response;
  } = {},
) {
  const calls: Calls = { lists: 0, posts: [] };
  const done = () => HttpResponse.json(agentRequestFixture({ status: 'answered' }));
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/agent-requests/received', () => {
      calls.lists += 1;
      return HttpResponse.json(agentRequestPageFixture(received));
    }),
    http.get('*/v1/agent-requests/sent', () => HttpResponse.json(agentRequestPageFixture(sent))),
    http.post(`*/v1/agent-requests/${ID}/answer`, async ({ request }) => {
      calls.posts.push({ path: 'answer', body: await request.json() });
      return (answer ?? done)();
    }),
    http.post(`*/v1/agent-requests/${ID}/close`, async ({ request }) => {
      const text = await request.text();
      calls.posts.push({ path: 'close', body: text || undefined });
      return (close ?? done)();
    }),
  );
  return calls;
}
const problem =
  (status: number, code: string, headers: Record<string, string> = {}) =>
  () =>
    HttpResponse.json(
      { title: 'x', status, code },
      { status, headers: { 'content-type': 'application/problem+json', ...headers } },
    );
const open = async (path = '/solicitudes') => {
  mountApp(path);
  await screen.findByRole('heading', { level: 1, name: t.title }, { timeout: 20_000 });
};
const answerBtn = () => screen.queryByRole('button', { name: new RegExp(`^${t.actions.answer}`) });
const closeBtn = () => screen.queryByRole('button', { name: new RegExp(`^${t.actions.close}`) });
const must = <T,>(value: T | null): T => {
  if (value === null) throw new Error('el elemento debía existir');
  return value;
};

describe('responder', () => {
  it('muestra la solicitud original, envía la respuesta recortada y refresca', async () => {
    const calls = setup(BROKER);
    await open();
    await userEvent.click(
      must(await screen.findByRole('button', { name: new RegExp(`^${t.actions.answer}`) })),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('¿Sigue disponible?')).toBeInTheDocument();
    expect(dialog.getByText(t.kinds.information)).toBeInTheDocument();
    await userEvent.type(dialog.getByRole('textbox'), '  Sí, disponible  ');
    await userEvent.click(dialog.getByRole('button', { name: t.actions.answer }));
    await waitFor(() =>
      expect(calls.posts).toEqual([{ path: 'answer', body: { response: 'Sí, disponible' } }]),
    );
    await waitFor(() => expect(calls.lists).toBeGreaterThan(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  }, 30_000);

  it('un texto vacío bloquea el envío', async () => {
    setup(BROKER);
    await open();
    await userEvent.click(
      must(await screen.findByRole('button', { name: new RegExp(`^${t.actions.answer}`) })),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('button', { name: t.actions.answer })).toBeDisabled();
  }, 30_000);

  it('un 409 se explica dentro del diálogo y refresca la lista', async () => {
    const calls = setup(BROKER, { answer: problem(409, 'invalid_request_transition') });
    await open();
    await userEvent.click(
      must(await screen.findByRole('button', { name: new RegExp(`^${t.actions.answer}`) })),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByRole('textbox'), 'Sí');
    await userEvent.click(dialog.getByRole('button', { name: t.actions.answer }));
    expect(await dialog.findByText(t.errors.transition)).toBeInTheDocument();
    await waitFor(() => expect(calls.lists).toBeGreaterThan(1));
  }, 30_000);

  it('un 429 deshabilita el botón con cuenta atrás', async () => {
    setup(BROKER, { answer: problem(429, 'rate_limited', { 'retry-after': '30' }) });
    await open();
    await userEvent.click(
      must(await screen.findByRole('button', { name: new RegExp(`^${t.actions.answer}`) })),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByRole('textbox'), 'Sí');
    await userEvent.click(dialog.getByRole('button', { name: t.actions.answer }));
    expect(await dialog.findByText(/Espere \d+ s/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: t.actions.answer })).toBeDisabled();
  }, 30_000);
});

describe('cerrar', () => {
  it('pide confirmación: cancelar no llama, confirmar sí', async () => {
    const calls = setup(BROKER);
    await open();
    await userEvent.click(
      must(await screen.findByRole('button', { name: new RegExp(`^${t.actions.close}`) })),
    );
    let dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t.actions.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.posts).toEqual([]);
    await userEvent.click(must(closeBtn()));
    dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t.actions.close }));
    await waitFor(() => expect(calls.posts).toEqual([{ path: 'close', body: undefined }]));
  }, 30_000);
});

describe('acciones por rol', () => {
  it('read_only no ve botones en ninguna bandeja', async () => {
    setup(
      brokerMeFixture({
        permissions: {
          'agent_request.read_received': 'agency',
          'agent_request.read_sent': 'agency',
        },
      }),
    );
    await open();
    await screen.findByRole('link', { name: '50C-1557984' });
    expect(answerBtn()).not.toBeInTheDocument();
    expect(closeBtn()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: t.tabs.sent }));
    await screen.findByRole('link', { name: '50C-1557984' });
    expect(closeBtn()).not.toBeInTheDocument();
  }, 30_000);

  it('agent responde recibidas nuevas y cierra sus enviadas', async () => {
    setup(AGENT);
    await open();
    expect(
      await screen.findByRole('button', { name: new RegExp(`^${t.actions.answer}`) }),
    ).toBeEnabled();
    await userEvent.click(screen.getByRole('tab', { name: t.tabs.sent }));
    expect(
      await screen.findByRole('button', { name: new RegExp(`^${t.actions.close}`) }),
    ).toBeEnabled();
  }, 30_000);

  it('ninguno ve acciones en una solicitud cerrada', async () => {
    setup(BROKER, { received: [agentRequestFixture({ status: 'closed' })] });
    await open('/solicitudes?estado=todas');
    await screen.findByRole('link', { name: '50C-1557984' });
    expect(answerBtn()).not.toBeInTheDocument();
    expect(closeBtn()).not.toBeInTheDocument();
  }, 30_000);
});
