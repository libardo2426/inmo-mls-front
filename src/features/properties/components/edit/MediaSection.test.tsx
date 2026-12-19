import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';
import {
  meFixture,
  pendingMediaFixture,
  propertyDetailFixture,
  readyPhotoFixture,
  uploadTicketFixture,
} from '@/test/fixtures';
import { validConfig } from '@/test/mount';
import { server } from '@/test/server';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { MediaSection } from './MediaSection';

const t = es.properties.media;
const origin = 'http://localhost:3000';
const config = loadConfig({ __APP_CONFIG__: validConfig });
const client = createHttpClient({ config, origin });
const ID = propertyDetailFixture().id;
const photoId = (n: number) => `0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5d0${String(n)}`;
const photos = [1, 2, 3, 4].map((n) =>
  readyPhotoFixture({
    id: photoId(n),
    position: n - 1,
    variants: [{ width: 320, url: `https://cdn.test/${String(n)}.jpg` }],
  }),
);

function detail(media: Record<string, unknown> = {}) {
  return propertyDetailFixture({
    allowedActions: { ...propertyDetailFixture().allowedActions, manageMedia: true },
    media: {
      photos,
      floorPlans: [],
      links: [],
      photoRequirement: { min: 6, current: 4, met: false },
      pending: [],
      ...media,
    },
  }) as unknown as PropertyDetail;
}

type Call = { method: string; path: string; body: unknown };

function setup(property: PropertyDetail, overrides: { reorder?: () => Response } = {}) {
  const calls: Call[] = [];
  const record = (method: string, path: string, body: unknown) =>
    calls.push({ method, path, body });
  server.use(
    http.get(`${origin}/v1/properties/${ID}`, () => HttpResponse.json(property)),
    http.put(`${origin}/v1/properties/${ID}/media/order`, async ({ request }) => {
      record('PUT', 'order', await request.json());
      return overrides.reorder?.() ?? new HttpResponse(null, { status: 204 });
    }),
    http.put(`${origin}/v1/properties/${ID}/media-links`, async ({ request }) => {
      record('PUT', 'links', await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${origin}/v1/media/:id`, ({ params }) => {
      record('DELETE', String(params.id), null);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${origin}/v1/properties/${ID}/media/uploads`, async ({ request }) => {
      record('POST', 'uploads', await request.json());
      return HttpResponse.json(uploadTicketFixture(), { status: 201 });
    }),
  );
  render(
    <Providers config={config} queryClient={createQueryClient()} http={client}>
      <PermissionsProvider me={meFixture()}>
        <MediaSection property={property} />
      </PermissionsProvider>
    </Providers>,
  );
  return { calls, user: userEvent.setup() };
}

const grid = () => screen.getByRole('list', { name: t.photos });
const order = () =>
  within(grid())
    .getAllByRole('img')
    .map((img) => img.getAttribute('alt'));

// jsdom no calcula layout: se simula una fila horizontal para que dnd-kit pueda ordenar con teclado.
let restore: (() => void) | undefined;
beforeEach(() => {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function rect(this: Element) {
    const item = this.closest('[data-sortable-index]') ?? this;
    const index = Number(item.getAttribute('data-sortable-index') ?? 0);
    return {
      x: index * 100,
      y: 0,
      left: index * 100,
      top: 0,
      width: 90,
      height: 90,
      right: index * 100 + 90,
      bottom: 90,
      toJSON: () => ({}),
    } as DOMRect;
  };
  restore = () => {
    Element.prototype.getBoundingClientRect = original;
  };
});
afterEach(() => restore?.());

describe('MediaSection', () => {
  it('muestra el contador de fotos para publicar', () => {
    setup(detail());
    expect(screen.getByText(t.counter(4, 6))).toBeInTheDocument();
  });

  it('Mover al inicio envía el orden nuevo con todos los ids', async () => {
    const { calls, user } = setup(detail());
    await user.click(screen.getByRole('button', { name: t.itemActions(3) }));
    await user.click(await screen.findByRole('menuitem', { name: t.moveStart }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: 'PUT',
      path: 'order',
      body: { kind: 'photo', mediaIds: [photoId(3), photoId(1), photoId(2), photoId(4)] },
    });
  });

  it('reordena con teclado y envía todos los ids', async () => {
    const { calls, user } = setup(detail());
    screen.getByRole('button', { name: t.handle(1) }).focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowRight}');
    await user.keyboard(' ');
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual({
      kind: 'photo',
      mediaIds: [photoId(2), photoId(1), photoId(3), photoId(4)],
    });
  });

  it('revierte el orden si el PUT falla y avisa', async () => {
    const { user } = setup(detail(), {
      reorder: () =>
        HttpResponse.json(
          { title: 'x', status: 500, code: 'internal' },
          { status: 500, headers: { 'content-type': 'application/problem+json' } },
        ),
    });
    const before = order();
    await user.click(screen.getByRole('button', { name: t.itemActions(4) }));
    await user.click(await screen.findByRole('menuitem', { name: t.moveStart }));
    expect(await screen.findByText(t.reorderError)).toBeInTheDocument();
    expect(order()).toEqual(before);
  });

  it('borrar pide confirmación y llama DELETE /v1/media/{id}', async () => {
    const { calls, user } = setup(detail());
    await user.click(screen.getByRole('button', { name: t.itemActions(2) }));
    await user.click(await screen.findByRole('menuitem', { name: t.delete }));
    const dialog = await screen.findByRole('dialog', { name: t.deleteTitle });
    expect(calls).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: t.delete }));
    await waitFor(() =>
      expect(calls).toEqual([{ method: 'DELETE', path: photoId(2), body: null }]),
    );
  });

  it('un borrado que falla muestra el error y no lo arrastra al diálogo de otra foto', async () => {
    const { user } = setup(detail());
    server.use(
      http.delete(`${origin}/v1/media/${photoId(1)}`, () =>
        HttpResponse.json(
          { title: 'x', status: 403, code: 'not_property_editor' },
          { status: 403, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    await user.click(screen.getByRole('button', { name: t.itemActions(1) }));
    await user.click(await screen.findByRole('menuitem', { name: t.delete }));
    let dialog = await screen.findByRole('dialog', { name: t.deleteTitle });
    await user.click(within(dialog).getByRole('button', { name: t.delete }));
    expect(await within(dialog).findByText(es.properties.errors.notEditor)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: t.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: t.itemActions(2) }));
    await user.click(await screen.findByRole('menuitem', { name: t.delete }));
    dialog = await screen.findByRole('dialog', { name: t.deleteTitle });
    expect(within(dialog).queryByText(es.properties.errors.notEditor)).not.toBeInTheDocument();
  });

  it('si falla quitar una foto rechazada de la lista, se muestra el error', async () => {
    const rejectedId = photoId(9);
    const { user } = setup(
      detail({ pending: [pendingMediaFixture({ id: rejectedId, status: 'rejected' })] }),
    );
    server.use(
      http.delete(`${origin}/v1/media/${rejectedId}`, () =>
        HttpResponse.json(
          { title: 'x', status: 403, code: 'not_property_editor' },
          { status: 403, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    const queue = screen.getByRole('list', { name: t.queueLabel });
    await user.click(within(queue).getByRole('button', { name: t.remove }));
    expect(await screen.findByRole('alert')).toHaveTextContent(es.properties.errors.notEditor);
  });

  it('rechaza un archivo .gif sin pedir ticket', async () => {
    const { calls } = setup(detail());
    // Arrastrar y soltar no pasa por `accept`: la validación del archivo debe frenarlo igual.
    const user = userEvent.setup({ applyAccept: false });
    const [photoInput] = screen.getAllByLabelText(t.chooseFiles);
    if (!photoInput) throw new Error('falta el selector de archivos');
    await user.upload(photoInput, new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(
      await screen.findByText(es.properties.uploads.invalidType('JPEG, PNG o WebP')),
    ).toBeInTheDocument();
    expect(calls.filter((c) => c.path === 'uploads')).toEqual([]);
  });

  it('una foto rejected se muestra rechazada con opción de quitarla', async () => {
    const rejectedId = photoId(9);
    const { calls, user } = setup(
      detail({ pending: [pendingMediaFixture({ id: rejectedId, status: 'rejected' })] }),
    );
    const queue = screen.getByRole('list', { name: t.queueLabel });
    expect(within(queue).getByText(t.pendingStatus.rejected)).toBeInTheDocument();
    await user.click(within(queue).getByRole('button', { name: t.remove }));
    await waitFor(() =>
      expect(calls).toEqual([{ method: 'DELETE', path: rejectedId, body: null }]),
    );
  });

  it('enlaces: rechaza http:// y guarda https://', async () => {
    const { calls, user } = setup(detail());
    await user.click(screen.getByRole('button', { name: t.links.add }));
    const url = screen.getByLabelText(t.links.url);
    await user.type(url, 'http://inseguro.test/v');
    await user.click(screen.getByRole('button', { name: t.links.save }));
    expect(screen.getByText(t.links.invalidUrl)).toBeInTheDocument();
    expect(calls).toEqual([]);
    await user.clear(url);
    await user.type(url, 'https://youtu.be/abc');
    await user.click(screen.getByRole('button', { name: t.links.save }));
    expect(await screen.findByText(t.links.saved)).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: 'PUT',
        path: 'links',
        body: { links: [{ kind: 'video', url: 'https://youtu.be/abc' }] },
      },
    ]);
  });
});
