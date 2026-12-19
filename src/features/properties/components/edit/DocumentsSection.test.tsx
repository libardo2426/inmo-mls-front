import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/app/providers';
import { createQueryClient } from '@/app/query-client';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';
import { meFixture, propertyDetailFixture, uploadTicketFixture } from '@/test/fixtures';
import { validConfig } from '@/test/mount';
import { server } from '@/test/server';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { DocumentsSection } from './DocumentsSection';

const t = es.properties.documentsEdit;
const origin = 'http://localhost:3000';
const config = loadConfig({ __APP_CONFIG__: validConfig });
const client = createHttpClient({ config, origin });
const base = propertyDetailFixture();
const ID = base.id;
const DOC = base.documents[0]?.id ?? '';
const MINE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b77';

function detail(canRemove: boolean) {
  const mandate = base.mandates[0];
  return propertyDetailFixture({
    allowedActions: { ...base.allowedActions, manageDocuments: true },
    mandates: [{ ...mandate, id: MINE, mine: true }],
    documents: [{ ...base.documents[0], allowedActions: { remove: canRemove } }],
  }) as unknown as PropertyDetail;
}

type Call = { method: string; path: string; body: unknown };

function setup(property: PropertyDetail) {
  const calls: Call[] = [];
  const record = (method: string, path: string, body: unknown) =>
    calls.push({ method, path, body });
  server.use(
    http.get(`${origin}/v1/properties/${ID}`, () => HttpResponse.json(property)),
    http.post(`${origin}/v1/properties/${ID}/documents/uploads`, async ({ request }) => {
      record('POST', 'uploads', await request.json());
      return HttpResponse.json(uploadTicketFixture(), { status: 201 });
    }),
    http.put('https://s3.test/bucket/key', () => new HttpResponse(null, { status: 200 })),
    http.post(`${origin}/v1/documents/:id/complete`, ({ params }) => {
      record('POST', `complete:${String(params.id)}`, null);
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${origin}/v1/documents/:id`, ({ params }) => {
      record('DELETE', String(params.id), null);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  render(
    <Providers config={config} queryClient={createQueryClient()} http={client}>
      <PermissionsProvider me={meFixture()}>
        <DocumentsSection property={property} />
      </PermissionsProvider>
    </Providers>,
  );
  return { calls, user: userEvent.setup({ applyAccept: false }) };
}

const pdf = (name = 'a.pdf', size = 10) =>
  new File([new Uint8Array(size)], name, { type: 'application/pdf' });

describe('DocumentsSection', () => {
  it('sube con visibilidad property_agencies y la envía en el ticket', async () => {
    const { calls, user } = setup(detail(true));
    await user.selectOptions(screen.getByLabelText(t.kind), 'deed');
    await user.selectOptions(screen.getByLabelText(t.visibility), 'property_agencies');
    await user.upload(screen.getByLabelText(t.chooseFiles), pdf('escritura.pdf', 10));
    await waitFor(() => expect(calls.some((c) => c.path === 'uploads')).toBe(true));
    expect(calls.find((c) => c.path === 'uploads')?.body).toEqual({
      kind: 'deed',
      visibility: 'property_agencies',
      fileName: 'escritura.pdf',
      contentType: 'application/pdf',
      size: 10,
    });
  });

  it('la visibilidad por defecto es agency', async () => {
    const { calls, user } = setup(detail(true));
    await user.upload(screen.getByLabelText(t.chooseFiles), pdf());
    await waitFor(() => expect(calls.some((c) => c.path === 'uploads')).toBe(true));
    expect(calls.find((c) => c.path === 'uploads')?.body).toMatchObject({ visibility: 'agency' });
  });

  it('mandate_support exige elegir encargo', async () => {
    const { calls, user } = setup(detail(true));
    await user.selectOptions(screen.getByLabelText(t.kind), 'mandate_support');
    await user.upload(screen.getByLabelText(t.chooseFiles), pdf());
    expect(await screen.findByText(t.mandateRequired)).toBeInTheDocument();
    expect(calls).toEqual([]);
    await user.selectOptions(screen.getByLabelText(new RegExp(t.mandate)), MINE);
    await user.upload(screen.getByLabelText(t.chooseFiles), pdf());
    await waitFor(() => expect(calls.some((c) => c.path === 'uploads')).toBe(true));
    expect(calls.find((c) => c.path === 'uploads')?.body).toMatchObject({
      kind: 'mandate_support',
      mandateId: MINE,
    });
  });

  it('oculta Eliminar si allowedActions.remove es false', () => {
    setup(detail(false));
    expect(screen.getByText('escritura.pdf')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t.deleteFor('escritura.pdf') }),
    ).not.toBeInTheDocument();
  });

  it('eliminar pide confirmación y llama DELETE /v1/documents/{id}', async () => {
    const { calls, user } = setup(detail(true));
    await user.click(screen.getByRole('button', { name: t.deleteFor('escritura.pdf') }));
    const dialog = await screen.findByRole('dialog', { name: t.deleteTitle });
    expect(calls).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: t.delete }));
    await waitFor(() => expect(calls).toEqual([{ method: 'DELETE', path: DOC, body: null }]));
  });

  it('rechaza un archivo de 20 MB + 1 byte', async () => {
    const { calls, user } = setup(detail(true));
    await user.upload(
      screen.getByLabelText(t.chooseFiles),
      pdf('grande.pdf', 20 * 1024 * 1024 + 1),
    );
    expect(await screen.findByText(es.properties.uploads.tooLarge(20))).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
