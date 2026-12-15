import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  meWithPermissions,
  moderationItemFixture,
  moderationMetricsFixture,
  moderationQueueFixture,
  propertyDetailFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const ADMIN = meWithPermissions({ 'moderation.read': 'network', 'moderation.decide': 'network' });
const COMPLIANCE = meWithPermissions({ 'moderation.read': 'network' });
const text = es.moderation.decisions;
const titles: Record<string, Record<string, string>> = text.titles;
const done: Record<string, Record<string, string>> = text.done;
const report = moderationItemFixture();
const duplicate = moderationItemFixture({
  kind: 'duplicate',
  status: 'pending',
  reason: null,
  message: null,
});
const problem = (status: number, code: string, headers: Record<string, string> = {}) =>
  HttpResponse.json(
    { title: 'x', status, code },
    { status, headers: { 'content-type': 'application/problem+json', ...headers } },
  );

function setup(
  item: object,
  {
    me = ADMIN,
    respond = () => new HttpResponse(null, { status: 204 }),
  }: { me?: typeof ADMIN; respond?: () => Response } = {},
) {
  const posts: Array<{ path: string; body: unknown }> = [];
  const queue: string[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/moderation/queue', ({ request }) => {
      queue.push(request.url);
      return HttpResponse.json(moderationQueueFixture([item]));
    }),
    http.get('*/v1/properties/:id', () => HttpResponse.json(propertyDetailFixture())),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.post('*/v1/moderation/:collection/:id/:decision', async ({ request }) => {
      posts.push({ path: new URL(request.url).pathname, body: await request.json() });
      return respond();
    }),
  );
  return { posts, queue, ...mountApp('/moderacion') };
}

async function openPanel(kind: 'report' | 'duplicate') {
  await userEvent.click(await screen.findByRole('button', { name: es.moderation.kinds[kind] }));
  return within(await screen.findByRole('dialog', { name: es.moderation.detail.title }));
}

async function openDecision(kind: 'report' | 'duplicate', decision: keyof typeof text.actions) {
  const panel = await openPanel(kind);
  await userEvent.click(panel.getByRole('button', { name: text.actions[decision] }));
  return within(await screen.findByRole('dialog', { name: titles[kind]?.[decision] }));
}

async function decide(kind: 'report' | 'duplicate', decision: keyof typeof text.actions) {
  const dialog = await openDecision(kind, decision);
  await userEvent.type(dialog.getByRole('textbox', { name: text.noteLabel }), 'Verificado');
  await userEvent.click(dialog.getByRole('button', { name: text.actions[decision] }));
  return dialog;
}

describe('decisiones de moderación', () => {
  it('un reporte abierto ofrece Resolver y Descartar', async () => {
    setup(report);
    const panel = await openPanel('report');
    expect(panel.getByRole('button', { name: 'Resolver' })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
  });

  it('un duplicado pendiente ofrece Confirmar y Descartar', async () => {
    setup(duplicate);
    const panel = await openPanel('duplicate');
    expect(panel.getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Descartar' })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: 'Resolver' })).not.toBeInTheDocument();
  });

  it.each(['report', 'duplicate'] as const)('compliance no ve decisiones en %s', async (kind) => {
    setup(kind === 'report' ? report : duplicate, { me: COMPLIANCE });
    const panel = await openPanel(kind);
    for (const name of Object.values(text.actions)) {
      expect(panel.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('un caso cerrado no ofrece decisiones', async () => {
    setup(moderationItemFixture({ status: 'resolved' }));
    const panel = await openPanel('report');
    for (const name of Object.values(text.actions)) {
      expect(panel.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('la nota es obligatoria: vacía, solo espacios o demasiado larga deshabilita', async () => {
    setup(report);
    const dialog = await openDecision('report', 'resolve');
    const note = dialog.getByRole('textbox', { name: text.noteLabel });
    const submit = dialog.getByRole('button', { name: text.actions.resolve });
    expect(submit).toBeDisabled();
    await userEvent.type(note, '   ');
    expect(submit).toBeDisabled();
    await userEvent.clear(note);
    await userEvent.click(note);
    await userEvent.paste('x'.repeat(2001));
    expect(submit).toBeDisabled();
  });

  it.each([
    ['report', 'resolve', 'reports'],
    ['report', 'dismiss', 'reports'],
    ['duplicate', 'confirm', 'duplicates'],
    ['duplicate', 'dismiss', 'duplicates'],
  ] as const)('%s %s envía la nota a su ruta y cierra el panel', async (kind, decision, path) => {
    const item = kind === 'report' ? report : duplicate;
    const { posts } = setup(item);
    await decide(kind, decision);
    expect(await screen.findByText(done[kind]?.[decision] ?? 'sin texto')).toBeInTheDocument();
    expect(posts).toEqual([
      {
        path: `/v1/moderation/${path}/${item.id}/${decision}`,
        body: { note: 'Verificado' },
      },
    ]);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('tras decidir se vuelve a pedir la cola', async () => {
    const { queue } = setup(report);
    await decide('report', 'resolve');
    await vi.waitFor(() => expect(queue.length).toBeGreaterThan(1));
  });

  it('tras decidir se invalidan las métricas', async () => {
    let metrics = 0;
    server.use(
      http.get('*/v1/moderation/metrics', () => {
        metrics += 1;
        return HttpResponse.json(moderationMetricsFixture());
      }),
    );
    const { history } = setup(report);
    history.push('/');
    await screen.findByText('12.345');
    history.push('/moderacion');
    await decide('report', 'resolve');
    await screen.findByText(text.done.report.resolve);
    history.push('/');
    await vi.waitFor(() => expect(metrics).toBeGreaterThan(1));
  });

  it.each([
    ['report', 'resolve', 'report_already_closed'],
    ['duplicate', 'confirm', 'duplicate_already_decided'],
  ] as const)('409 en %s: cierra, avisa y recarga la cola', async (kind, decision, code) => {
    const { queue } = setup(kind === 'report' ? report : duplicate, {
      respond: () => problem(409, code),
    });
    await decide(kind, decision);
    expect(await screen.findByText(es.moderation.errors.alreadyDecided)).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await vi.waitFor(() => expect(queue.length).toBeGreaterThan(1));
  });

  it('429 muestra la cuenta atrás y bloquea el envío', async () => {
    setup(report, { respond: () => problem(429, 'rate_limited', { 'Retry-After': '30' }) });
    const dialog = await decide('report', 'resolve');
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      es.moderation.errors.rateLimited(30),
    );
    expect(dialog.getByRole('button', { name: text.actions.resolve })).toBeDisabled();
  });

  it('422 invalid_moderation_note muestra el mensaje en español', async () => {
    setup(report, { respond: () => problem(422, 'invalid_moderation_note') });
    const dialog = await decide('report', 'resolve');
    expect(await dialog.findByRole('alert')).toHaveTextContent(es.moderation.errors.invalidNote);
  });
});
