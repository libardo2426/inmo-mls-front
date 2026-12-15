import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  meWithPermissions,
  moderationItemFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const A = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b01';
const B = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b02';
const text = es.moderation.suspension;
const ME = meWithPermissions({ 'moderation.read': 'network', 'property.moderate': 'network' });
const SUSPENSION = { since: '2026-11-04T15:00:00.000Z', reason: 'Fotos falsas' };

type Suspension = typeof SUSPENSION | null;

/** Backend con estado: cada ficha recuerda su `mlsSuspension`. */
function setup({
  ids = [A],
  initial = {},
  moderate = true,
  fail,
}: {
  ids?: string[];
  initial?: Record<string, Suspension>;
  moderate?: boolean;
  fail?: { code: string; becomes: Suspension };
} = {}) {
  const state: Record<string, Suspension> = { [A]: null, [B]: null, ...initial };
  const calls: Array<{ method: string; path: string; body: string }> = [];
  const base = propertyDetailFixture();
  const detail = (id: string) =>
    propertyDetailFixture({
      id,
      uniqueIdentifier: id === A ? 'FICHA-A' : 'FICHA-B',
      mlsSuspension: state[id],
      allowedActions: { ...base.allowedActions, moderate },
    });
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(ME)),
    http.get('*/v1/moderation/queue', () =>
      HttpResponse.json(moderationQueueFixture([moderationItemFixture({ propertyIds: ids })])),
    ),
    http.get('*/v1/properties/:id', ({ params }) => HttpResponse.json(detail(String(params.id)))),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.all('*/v1/properties/:id/:action', async ({ request, params }) => {
      calls.push({
        method: request.method,
        path: new URL(request.url).pathname,
        body: await request.text(),
      });
      const id = String(params.id);
      if (fail) {
        state[id] = fail.becomes;
        return HttpResponse.json(
          { title: 'x', status: 409, code: fail.code },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        );
      }
      state[id] = request.method === 'DELETE' ? null : SUSPENSION;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  mountApp('/moderacion');
  return calls;
}

async function openPanel() {
  await userEvent.click(await screen.findByRole('button', { name: es.moderation.kinds.report }));
  return within(await screen.findByRole('dialog', { name: es.moderation.detail.title }));
}

async function suspend(panel: Awaited<ReturnType<typeof openPanel>>) {
  await userEvent.click(await panel.findByRole('button', { name: text.actions.suspend }));
  const dialog = within(await screen.findByRole('dialog', { name: text.titles.suspend }));
  await userEvent.type(dialog.getByRole('textbox', { name: text.reasonLabel }), 'Fotos falsas');
  await userEvent.click(dialog.getByRole('button', { name: text.actions.suspend }));
}

describe('suspensión de una ficha por el MLS', () => {
  it('sin suspensión ofrece «Suspender ficha»', async () => {
    setup();
    const panel = await openPanel();
    expect(await panel.findByRole('button', { name: text.actions.suspend })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: text.actions.lift })).not.toBeInTheDocument();
  });

  it('con suspensión ofrece «Levantar suspensión»', async () => {
    setup({ initial: { [A]: SUSPENSION } });
    const panel = await openPanel();
    expect(await panel.findByRole('button', { name: text.actions.lift })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: text.actions.suspend })).not.toBeInTheDocument();
  });

  it.each([null, SUSPENSION])(
    'con allowedActions.moderate=false no ofrece nada, aunque la sesión tenga property.moderate (%j)',
    async (suspension) => {
      setup({ moderate: false, initial: { [A]: suspension } });
      const panel = await openPanel();
      expect(await panel.findByText('FICHA-A')).toBeInTheDocument();
      expect(panel.queryByRole('button', { name: text.actions.suspend })).not.toBeInTheDocument();
      expect(panel.queryByRole('button', { name: text.actions.lift })).not.toBeInTheDocument();
    },
  );

  it('el motivo es obligatorio y admite hasta 500 caracteres', async () => {
    setup();
    const panel = await openPanel();
    await userEvent.click(await panel.findByRole('button', { name: text.actions.suspend }));
    const dialog = within(await screen.findByRole('dialog', { name: text.titles.suspend }));
    const submit = dialog.getByRole('button', { name: text.actions.suspend });
    expect(submit).toBeDisabled();
    const field = dialog.getByRole('textbox', { name: text.reasonLabel });
    await userEvent.click(field);
    await userEvent.paste('x'.repeat(500));
    expect(submit).toBeEnabled();
    await userEvent.paste('x');
    expect(submit).toBeDisabled();
  });

  it('suspender envía el motivo y la ficha pasa a mostrar la suspensión', async () => {
    const calls = setup();
    const panel = await openPanel();
    await suspend(panel);
    expect(
      await panel.findByText(es.moderation.detail.suspendedSince('04/11/2026')),
    ).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: 'POST',
        path: `/v1/properties/${A}/mls-suspension`,
        body: '{"reason":"Fotos falsas"}',
      },
    ]);
  });

  it('levantar es una confirmación sin campos, envía DELETE y la suspensión desaparece', async () => {
    const calls = setup({ initial: { [A]: SUSPENSION } });
    const panel = await openPanel();
    await userEvent.click(await panel.findByRole('button', { name: text.actions.lift }));
    const dialog = within(await screen.findByRole('dialog', { name: text.titles.lift }));
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: text.actions.lift }));
    expect(await panel.findByRole('button', { name: text.actions.suspend })).toBeInTheDocument();
    expect(panel.queryByText('Fotos falsas')).not.toBeInTheDocument();
    expect(calls).toEqual([
      { method: 'DELETE', path: `/v1/properties/${A}/mls-suspension`, body: '' },
    ]);
  });

  it('en un caso con dos fichas, suspender una no toca la otra', async () => {
    const calls = setup({ ids: [A, B] });
    const panel = await openPanel();
    const cardB = (await panel.findByText('FICHA-B')).closest('article');
    if (!cardB) throw new Error('falta la ficha B');
    await userEvent.click(within(cardB).getByRole('button', { name: text.actions.suspend }));
    const dialog = within(await screen.findByRole('dialog', { name: text.titles.suspend }));
    await userEvent.type(dialog.getByRole('textbox', { name: text.reasonLabel }), 'Fotos falsas');
    await userEvent.click(dialog.getByRole('button', { name: text.actions.suspend }));
    expect(
      await within(cardB).findByRole('button', { name: text.actions.lift }),
    ).toBeInTheDocument();
    expect(panel.getAllByRole('button', { name: text.actions.suspend })).toHaveLength(1);
    expect(calls.map((call) => call.path)).toEqual([`/v1/properties/${B}/mls-suspension`]);
  });

  it.each(['property_mls_suspended', 'invalid_status_transition'])(
    '409 %s cierra el diálogo, muestra el mensaje y recarga la ficha',
    async (code) => {
      setup({ fail: { code, becomes: SUSPENSION } });
      const panel = await openPanel();
      await suspend(panel);
      const message =
        code === 'property_mls_suspended'
          ? es.moderation.errors.alreadySuspended
          : es.moderation.errors.invalidTransition;
      expect(await panel.findByText(message)).toBeInTheDocument();
      expect(await panel.findByRole('button', { name: text.actions.lift })).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: text.titles.suspend })).not.toBeInTheDocument();
    },
  );
});
