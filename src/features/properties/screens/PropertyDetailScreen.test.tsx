import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencySummaryFixture, meWithPermissions, propertyDetailFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const READER = meWithPermissions({ 'property.read': 'network', 'agency.list': 'network' });
const detail = propertyDetailFixture();
const ID = detail.id;
const AGENCY_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';
const t = es.properties.detail;

const definitions = {
  propertyType: { code: 'apartment', label: 'Apartamento' },
  groups: [
    {
      code: 'general',
      label: 'General',
      fields: [
        { code: 'bedrooms', label: 'Habitaciones', type: 'integer', required: false },
        { code: 'parking', label: 'Parqueadero', type: 'boolean', required: false },
        {
          code: 'view',
          label: 'Vista',
          type: 'enum',
          required: false,
          options: [{ code: 'city', label: 'A la ciudad' }],
        },
      ],
      features: [{ code: 'balcony', label: 'Balcón amplio' }],
    },
  ],
};

type Respond = () => Response | Promise<Response>;
const ok =
  (overrides: Record<string, unknown> = {}) =>
  () =>
    HttpResponse.json(propertyDetailFixture(overrides));
const problem = (status: number, code: string) => () =>
  HttpResponse.json(
    { title: 'Falló', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

function setup(
  respond: Respond = ok(),
  {
    me = READER,
    defs = () => HttpResponse.json(definitions),
  }: { me?: typeof READER; defs?: Respond } = {},
) {
  const agencyRequests: URL[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get(`*/v1/properties/${ID}`, respond),
    http.get('*/v1/property-types/:code/definitions', defs),
    http.get('*/v1/agencies', ({ request }) => {
      agencyRequests.push(new URL(request.url));
      return HttpResponse.json({
        items: [agencySummaryFixture({ id: AGENCY_ID, tradeName: 'Inmobiliaria Demo' })],
        nextCursor: null,
      });
    }),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  return { agencyRequests };
}

const region = (name: string) => screen.findByRole('region', { name });
const loaded = () =>
  screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
const photo = (n: number, position: number) => ({
  id: `0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c0${String(n)}`,
  kind: 'photo',
  position,
  width: 800,
  height: 600,
  variants: [
    { width: 320, url: `https://cdn.test/${String(n)}-320.jpg` },
    { width: 1280, url: `https://cdn.test/${String(n)}-1280.jpg` },
  ],
});
const media = (overrides: Record<string, unknown>) => ({ ...detail.media, ...overrides });

describe('ficha: resumen', () => {
  it('muestra estado, precio por operación, comisión en porcentaje y fija, y editora', async () => {
    setup(
      ok({
        offeredCommissions: [
          {
            operation: 'sale',
            commission: { kind: 'percentage', basisPoints: 300, percentage: '3' },
          },
          {
            operation: 'lease',
            commission: { kind: 'fixed', amountMinor: '150000000', currency: 'COP' },
          },
        ],
      }),
    );
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const summary = within(await region(t.sections.summary));
    expect(summary.getByText(es.properties.status.active)).toBeInTheDocument();
    expect(summary.getByText(/350\.000\.000,00/)).toBeInTheDocument();
    expect(summary.getByText('3 %')).toBeInTheDocument();
    expect(summary.getByText(/1\.500\.000,00/)).toBeInTheDocument();
    expect(summary.getByText('Ana Pérez')).toBeInTheDocument();
  }, 30_000);

  it('cada allowedAction pendiente en true sale deshabilitada con «Disponible próximamente»; en false no sale', async () => {
    setup(
      ok({
        allowedActions: {
          ...detail.allowedActions,
          moderate: true,
        },
      }),
    );
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const summary = within(await region(t.sections.summary));
    expect(summary.getByRole('button', { name: t.actions.moderate })).toBeDisabled();
    expect(summary.getByText(t.actions.soon)).toBeInTheDocument();
  });

  it('la ficha muestra Editar con allowedActions.update, como enlace a la edición y no como botón pendiente', async () => {
    setup(ok({ allowedActions: { ...detail.allowedActions, update: true } }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const summary = within(await region(t.sections.summary));
    expect(summary.getByRole('link', { name: t.actions.update })).toHaveAttribute(
      'href',
      `/inmuebles/${ID}/editar?seccion=datos`,
    );
    expect(summary.queryByRole('button', { name: t.actions.update })).not.toBeInTheDocument();
    expect(summary.queryByText(t.actions.soon)).not.toBeInTheDocument();
  });

  it('con solo manageMedia también hay Editar (la sección que le toca)', async () => {
    setup(ok({ allowedActions: { ...detail.allowedActions, manageMedia: true } }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const summary = within(await region(t.sections.summary));
    expect(summary.getByRole('link', { name: t.actions.update })).toBeInTheDocument();
  });

  it('un agent sobre un inmueble ajeno no ve Editar (todas las acciones en false)', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.queryByRole('link', { name: t.actions.update })).not.toBeInTheDocument();
  });

  it('sin acciones permitidas no muestra ninguna ni el aviso', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.queryByText(t.actions.soon)).not.toBeInTheDocument();
  });
});

describe('ficha: galería', () => {
  it('muestra la foto de menor position y cambia al pulsar una miniatura', async () => {
    setup(ok({ media: media({ photos: [photo(2, 2), photo(1, 1)] }) }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const main = screen.getByRole('img', { name: t.gallery.photo(1, 2) });
    expect(main).toHaveAttribute('src', 'https://cdn.test/1-1280.jpg');
    await userEvent.click(screen.getByRole('button', { name: t.gallery.show(2, 2) }));
    expect(screen.getByRole('img', { name: t.gallery.photo(2, 2) })).toHaveAttribute(
      'src',
      'https://cdn.test/2-1280.jpg',
    );
  });

  it('sin fotos muestra el marcador', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.getByText(es.properties.search.noPhoto)).toBeInTheDocument();
  });

  it('con la imagen rota muestra el marcador', async () => {
    setup(ok({ media: media({ photos: [photo(1, 1)] }) }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    fireEvent.error(screen.getByRole('img', { name: t.gallery.photo(1, 1) }));
    expect(await screen.findByText(es.properties.search.noPhoto)).toBeInTheDocument();
  });
});

describe('ficha: detalles', () => {
  it('muestra los datos del inmueble', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    expect(data.getByText('Apartamento')).toBeInTheDocument();
    expect(data.getByText('Calle 1 # 2-3')).toBeInTheDocument();
    expect(data.getByText('Apartamento luminoso.')).toBeInTheDocument();
    expect(data.getByText(/85,5/)).toBeInTheDocument();
  });

  it('los atributos usan label del campo, label de la opción enum y Sí/No para booleanos', async () => {
    setup(ok({ attributes: { bedrooms: 3, parking: true, view: 'city' } }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    expect(await data.findByText('Habitaciones')).toBeInTheDocument();
    expect(data.getByText('Parqueadero')).toBeInTheDocument();
    expect(data.getByText(t.yes)).toBeInTheDocument();
    expect(data.getByText('A la ciudad')).toBeInTheDocument();
  });

  it('las características usan el label de la definición; un código sin definición se muestra tal cual', async () => {
    setup(ok({ features: ['balcony', 'helipad'] }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    expect(await data.findByText('Balcón amplio, helipad')).toBeInTheDocument();
  });

  it('si definitions falla se muestran el código y el valor', async () => {
    setup(ok({ attributes: { bedrooms: 3 } }), { defs: problem(500, 'internal') });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    expect(data.getByText('bedrooms')).toBeInTheDocument();
    expect(data.getByText('3')).toBeInTheDocument();
  });

  it('un atributo sin definición se muestra con su código', async () => {
    setup(ok({ attributes: { bedrooms: 3, solar_panels: 'sí' } }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    await data.findByText('Habitaciones');
    expect(data.getByText('solar_panels')).toBeInTheDocument();
  });

  it('muestra planos y enlaces de video o recorrido cuando llegan', async () => {
    setup(
      ok({
        media: media({
          floorPlans: [{ ...photo(3, 1), kind: 'floor_plan' }],
          links: [
            { kind: 'video', url: 'https://video.test/1' },
            { kind: 'virtual_tour', url: 'javascript:alert(1)' },
          ],
        }),
      }),
    );
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.getByRole('img', { name: t.gallery.floorPlan(1) })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: t.links.video });
    expect(link).toHaveAttribute('href', 'https://video.test/1');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('link', { name: t.links.virtual_tour })).not.toBeInTheDocument();
  });

  it('muestra la ubicación cuando llega', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    for (const shown of ['6,2', '-75,5']) {
      expect(document.body.textContent).toContain(shown);
    }
  });

  it('si no llegan address ni location no se pinta ninguna fila de dirección', async () => {
    setup(ok({ address: '', location: null }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const data = within(await region(t.sections.data));
    expect(data.queryByText(t.fields.address)).not.toBeInTheDocument();
    expect(data.queryByText(t.fields.coordinates)).not.toBeInTheDocument();
  });

  it('muestra cierre y suspensión del MLS cuando no son null', async () => {
    setup(
      ok({
        mlsSuspension: { since: '2026-11-02T10:00:00.000Z', reason: 'Datos en revisión' },
        closing: {
          operation: 'sale',
          price: { amountMinor: '34000000000', currency: 'COP' },
          closedOn: '2026-11-20',
          closingAgency: { id: AGENCY_ID, name: 'Inmobiliaria Cierre' },
          collaborator: null,
        },
      }),
    );
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(
      within(await region(t.sections.suspension)).getByText('Datos en revisión'),
    ).toBeVisible();
    const closing = within(await region(t.sections.closing));
    expect(closing.getByText(/340\.000\.000,00/)).toBeVisible();
    expect(closing.getByText('Inmobiliaria Cierre')).toBeVisible();
  });
});

describe('ficha: pestañas y navegación', () => {
  it('abre en Detalles', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.getByRole('tab', { name: t.tabs.details })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('tab en la URL abre esa pestaña', async () => {
    setup();
    mountApp(`/inmuebles/${ID}?tab=documents`);
    await loaded();
    expect(screen.getByRole('tab', { name: t.tabs.documents })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('escritura.pdf')).toBeVisible();
  });

  it('cambiar de pestaña escribe tab', async () => {
    setup();
    const { history } = mountApp(`/inmuebles/${ID}`);
    await loaded();
    await userEvent.click(screen.getByRole('tab', { name: t.tabs.history }));
    await waitFor(() => expect(history.location.search).toContain('tab=history'));
  });

  it('un tab inválido cae a Detalles', async () => {
    setup();
    mountApp(`/inmuebles/${ID}?tab=nada`);
    await loaded();
    expect(screen.getByRole('tab', { name: t.tabs.details })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('el enlace «Volver» conserva los filtros y no arrastra tab', async () => {
    setup();
    mountApp(`/inmuebles/${ID}?type=apartment&status=active&tab=history`);
    const back = await screen.findByRole('link', { name: t.back });
    expect(back.getAttribute('href')).toMatch(/^\/inmuebles\?/);
    expect(back.getAttribute('href')).toContain('type=apartment');
    expect(back.getAttribute('href')).toContain('status=active');
    expect(back.getAttribute('href')).not.toContain('tab=');
  });

  it('from=mine vuelve a /mis-inmuebles conservando los filtros y sin la pestaña', async () => {
    setup();
    mountApp(`/inmuebles/${ID}?from=mine&operation=sale&tab=history`);
    await loaded();
    expect(screen.getByRole('link', { name: t.back })).toHaveAttribute(
      'href',
      '/mis-inmuebles?operation=sale',
    );
  });
});

describe('ficha: historial', () => {
  const entry = (
    field: string,
    oldValue: unknown,
    newValue: unknown,
    changedAt: string,
    agencyId: string | null = AGENCY_ID,
  ) => ({ field, oldValue, newValue, agencyId, userId: null, changedAt });
  const timeline = async () =>
    within(await region(t.sections.history)).getByRole('list', { name: t.history.caption });

  it('las entradas salen de la más reciente a la más antigua, en una lista ordenada', async () => {
    setup(
      ok({
        history: [
          entry('status', { status: 'draft' }, { status: 'active' }, '2026-10-21T10:00:00.000Z'),
          entry('status', { status: 'active' }, { status: 'reserved' }, '2026-11-21T10:00:00.000Z'),
        ],
      }),
    );
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    const list = await timeline();
    expect(list.tagName).toBe('OL');
    const items = within(list).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Activo → Reservado');
    expect(items[1]).toHaveTextContent('Borrador → Activo');
  });

  it('un cambio de editora muestra nombres, no ids', async () => {
    setup(ok({ history: [entry('editor', null, AGENCY_ID, '2026-10-21T10:00:00.000Z')] }));
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    const list = await timeline();
    expect(list).toHaveTextContent('— → Inmobiliaria Demo');
    expect(list).not.toHaveTextContent(AGENCY_ID);
  });

  it('un field desconocido muestra su código y ningún valor produce [object Object]', async () => {
    setup(ok({ history: [entry('nuevo_campo', { a: 1 }, { b: 2 }, '2026-10-21T10:00:00.000Z')] }));
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    const list = await timeline();
    expect(list).toHaveTextContent('nuevo_campo');
    expect(list).not.toHaveTextContent('[object Object]');
  });

  it('el precio del alta llega sin moneda: se muestra con la del precio de lista y su operación', async () => {
    setup(
      ok({
        listPrices: [{ operation: 'sale', price: { amountMinor: '45000000000', currency: 'COP' } }],
        history: [
          entry(
            'list_price',
            null,
            { operation: 'sale', amountMinor: '45000000000' },
            '2026-10-21T10:00:00.000Z',
          ),
        ],
      }),
    );
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    const list = await timeline();
    expect(list).toHaveTextContent('450.000.000');
    expect(list).toHaveTextContent(`${t.history.fields.list_price} · ${t.operations.sale}`);
  });

  it('la comisión tiene su etiqueta', async () => {
    setup(
      ok({
        history: [
          entry(
            'offered_commission',
            null,
            { operation: 'sale', kind: 'percentage', basisPoints: 300, percentage: '3' },
            '2026-10-21T10:00:00.000Z',
          ),
        ],
      }),
    );
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    const list = await timeline();
    expect(list).toHaveTextContent(t.history.fields.offered_commission);
    expect(list).toHaveTextContent('3 %');
  });

  it('sin agency.list no se pide /v1/agencies y el nombre sale de los encargos', async () => {
    const { agencyRequests } = setup(ok(), {
      me: meWithPermissions({ 'property.read': 'network' }),
    });
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    expect(await timeline()).toHaveTextContent('Inmobiliaria Demo');
    expect(agencyRequests).toHaveLength(0);
  });

  it('sin historial muestra el estado vacío', async () => {
    setup(ok({ history: [] }));
    mountApp(`/inmuebles/${ID}?tab=history`);
    await loaded();
    expect(within(await region(t.sections.history)).getByText(t.history.empty)).toBeVisible();
  });
});

describe('ficha: documentos', () => {
  const doc = detail.documents[0];
  if (!doc) throw new Error('la fixture debe traer un documento');
  const name = t.documents.downloadFor(doc.fileName);
  function downloads(
    respond: Respond = () =>
      HttpResponse.json({
        url: 'https://files.test/escritura.pdf?sig=1',
        expiresInSeconds: 60,
        fileName: 'escritura.pdf',
        contentType: 'application/pdf',
      }),
  ) {
    const calls: string[] = [];
    server.use(
      http.get('*/v1/documents/:id/download', ({ params }) => {
        calls.push(String(params.id));
        return respond();
      }),
    );
    return calls;
  }
  const open = async () => {
    mountApp(`/inmuebles/${ID}?tab=documents`);
    await loaded();
    return region(t.sections.documents);
  };

  it('lista exactamente los documentos recibidos, con tipo, visibilidad, tamaño y fecha', async () => {
    setup();
    const docs = within(await open());
    expect(docs.getAllByRole('row')).toHaveLength(2);
    expect(docs.getByText('escritura.pdf')).toBeInTheDocument();
    expect(docs.getByText(t.documents.kinds.deed)).toBeInTheDocument();
    expect(docs.getByText(t.documents.visibility.agency)).toBeInTheDocument();
    expect(docs.getByText('117 KB')).toBeInTheDocument();
    expect(docs.getByText(/2026/)).toBeInTheDocument();
  });

  it('no llama a /download hasta que se pulsa Descargar', async () => {
    setup();
    const calls = downloads();
    await open();
    expect(calls).toEqual([]);
  });

  const fakeTab = () => ({
    opener: window as unknown,
    location: { href: '' },
    close: vi.fn(),
  });

  it('Descargar abre la pestaña dentro del clic y la lleva a la url recibida', async () => {
    setup();
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('*/v1/documents/:id/download', async () => {
        await gate;
        return HttpResponse.json({
          url: 'https://files.test/escritura.pdf?sig=1',
          expiresInSeconds: 60,
          fileName: 'escritura.pdf',
          contentType: 'application/pdf',
        });
      }),
    );
    const tab = fakeTab();
    const spy = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    try {
      const docs = within(await open());
      await userEvent.click(docs.getByRole('button', { name }));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(tab.location.href).toBe('');
      release();
      await waitFor(() => expect(tab.location.href).toBe('https://files.test/escritura.pdf?sig=1'));
      expect(tab.opener).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('si el navegador no deja abrir la pestaña, usa un enlace', async () => {
    setup();
    downloads();
    const open_ = vi.spyOn(window, 'open').mockReturnValue(null);
    const clicked: HTMLAnchorElement[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    try {
      const docs = within(await open());
      await userEvent.click(docs.getByRole('button', { name }));
      await waitFor(() => expect(clicked).toHaveLength(1));
      expect(clicked[0]?.href).toBe('https://files.test/escritura.pdf?sig=1');
      expect(clicked[0]?.rel).toBe('noopener noreferrer');
    } finally {
      click.mockRestore();
      open_.mockRestore();
    }
  });

  it('dos descargas del mismo documento hacen dos peticiones', async () => {
    setup();
    const calls = downloads();
    const spy = vi.spyOn(window, 'open').mockImplementation(() => fakeTab() as unknown as Window);
    try {
      const docs = within(await open());
      const button = docs.getByRole('button', { name });
      await userEvent.click(button);
      await waitFor(() => expect(calls).toHaveLength(1));
      await waitFor(() => expect(button).toBeEnabled());
      await userEvent.click(button);
      await waitFor(() => expect(calls).toEqual([doc.id, doc.id]));
    } finally {
      spy.mockRestore();
    }
  });

  it.each([
    [403, 'forbidden'],
    [404, 'not_found'],
  ])('un %s muestra un mensaje en español y la lista sigue visible', async (status, code) => {
    setup();
    downloads(problem(status, code));
    const tab = fakeTab();
    const spy = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    try {
      const docs = within(await open());
      await userEvent.click(docs.getByRole('button', { name }));
      expect(await docs.findByRole('alert')).toHaveTextContent(
        status === 403 ? es.properties.errors.forbidden : es.properties.errors.notFound,
      );
      expect(docs.getByText('escritura.pdf')).toBeVisible();
      expect(tab.close).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('sin documentos muestra el estado vacío', async () => {
    setup(ok({ documents: [] }));
    expect(within(await open()).getByText(t.documents.empty)).toBeVisible();
  });
});

describe('ficha: reportar', () => {
  const r = es.properties.report;
  const REPORTER = meWithPermissions({
    'property.read': 'network',
    'property_report.create': 'own',
  });
  function reports(
    respond: Respond = () =>
      HttpResponse.json({ reportId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5d01' }, { status: 201 }),
  ) {
    const bodies: unknown[] = [];
    server.use(
      http.post(`*/v1/properties/${ID}/reports`, async ({ request }) => {
        bodies.push(await request.json());
        return respond();
      }),
    );
    return bodies;
  }
  async function openDialog() {
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: r.open }));
    return within(await screen.findByRole('dialog', { name: r.title }));
  }
  async function choose(dialog: ReturnType<typeof within>, reason: string) {
    await userEvent.click(dialog.getByRole('combobox', { name: r.reason }));
    await userEvent.click(await screen.findByRole('option', { name: reason }));
  }

  it('read_only no ve Reportar', async () => {
    setup(ok(), { me: meWithPermissions({ 'property.read': 'network' }) });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.queryByRole('button', { name: r.open })).not.toBeInTheDocument();
  });

  it('en una ficha propia no aparece Reportar', async () => {
    setup(ok({ mandates: [{ ...detail.mandates[0], mine: true, active: true }] }), {
      me: REPORTER,
    });
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.queryByRole('button', { name: r.open })).not.toBeInTheDocument();
  });

  it('no se puede enviar sin motivo ni con mensaje en blanco', async () => {
    setup(ok(), { me: REPORTER });
    const dialog = await openDialog();
    const submit = dialog.getByRole('button', { name: r.submit });
    expect(submit).toBeDisabled();
    await userEvent.type(dialog.getByRole('textbox', { name: r.message }), 'El precio está mal');
    expect(submit).toBeDisabled();
    await choose(dialog, r.reasons.wrong_data);
    expect(submit).toBeEnabled();
    await userEvent.clear(dialog.getByRole('textbox', { name: r.message }));
    await userEvent.type(dialog.getByRole('textbox', { name: r.message }), '   ');
    expect(submit).toBeDisabled();
  });

  it('un mensaje de más de 2000 caracteres bloquea el envío', async () => {
    setup(ok(), { me: REPORTER });
    const dialog = await openDialog();
    await choose(dialog, r.reasons.other);
    fireEvent.change(dialog.getByRole('textbox', { name: r.message }), {
      target: { value: 'x'.repeat(2001) },
    });
    expect(dialog.getByRole('button', { name: r.submit })).toBeDisabled();
  });

  it('relatedPropertyId solo se muestra y se envía con motivo duplicate', async () => {
    setup(ok(), { me: REPORTER });
    const bodies = reports();
    const dialog = await openDialog();
    expect(dialog.queryByRole('textbox', { name: r.related })).not.toBeInTheDocument();
    await choose(dialog, r.reasons.duplicate);
    await userEvent.type(
      dialog.getByRole('textbox', { name: r.related }),
      '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5d02',
    );
    await choose(dialog, r.reasons.other);
    expect(dialog.queryByRole('textbox', { name: r.related })).not.toBeInTheDocument();
    await userEvent.type(dialog.getByRole('textbox', { name: r.message }), 'Algo raro');
    await userEvent.click(dialog.getByRole('button', { name: r.submit }));
    await waitFor(() => expect(bodies).toEqual([{ reason: 'other', message: 'Algo raro' }]));
  });

  it('un id que no es UUID bloquea el envío con mensaje', async () => {
    setup(ok(), { me: REPORTER });
    const dialog = await openDialog();
    await choose(dialog, r.reasons.duplicate);
    await userEvent.type(dialog.getByRole('textbox', { name: r.message }), 'Es la misma casa');
    await userEvent.type(dialog.getByRole('textbox', { name: r.related }), 'abc');
    expect(dialog.getByText(r.relatedInvalid)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: r.submit })).toBeDisabled();
  });

  it('éxito: POST con el mensaje recortado, cierra el diálogo y muestra confirmación', async () => {
    setup(ok(), { me: REPORTER });
    const bodies = reports();
    const dialog = await openDialog();
    await choose(dialog, r.reasons.already_sold);
    await userEvent.type(dialog.getByRole('textbox', { name: r.message }), '  Se vendió ayer  ');
    await userEvent.click(dialog.getByRole('button', { name: r.submit }));
    expect(await screen.findByText(r.done)).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bodies).toEqual([{ reason: 'already_sold', message: 'Se vendió ayer' }]);
  });

  it.each([
    [409, 'duplicate_open_report', es.properties.errors.duplicateReport],
    [429, 'rate_limited', es.properties.errors.rateLimited(0)],
    [422, 'own_property_report', es.properties.errors.ownProperty],
  ])(
    '%s %s muestra su mensaje y el diálogo sigue abierto con lo escrito',
    async (status, code, message) => {
      setup(ok(), { me: REPORTER });
      reports(problem(status, code));
      const dialog = await openDialog();
      await choose(dialog, r.reasons.other);
      await userEvent.type(dialog.getByRole('textbox', { name: r.message }), 'Mi mensaje');
      await userEvent.click(dialog.getByRole('button', { name: r.submit }));
      expect(await dialog.findByRole('alert')).toHaveTextContent(message);
      expect(dialog.getByRole('textbox', { name: r.message })).toHaveValue('Mi mensaje');
    },
  );
});

describe('ficha: estados', () => {
  it('mientras carga muestra el estado de carga', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    setup(async () => {
      await gate;
      return HttpResponse.json(detail);
    });
    mountApp(`/inmuebles/${ID}`);
    expect(await screen.findByRole('status', { name: es.states.loading })).toBeInTheDocument();
    release();
    await loaded();
  });

  it('el 404 muestra que el inmueble no existe', async () => {
    setup(problem(404, 'property_not_found'));
    mountApp(`/inmuebles/${ID}`);
    expect(await screen.findByText(t.notFound)).toBeVisible();
  });

  it('un 403 muestra el estado sin acceso', async () => {
    setup(problem(403, 'forbidden'));
    mountApp(`/inmuebles/${ID}`);
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
  });

  it('sin property.read muestra ForbiddenState', async () => {
    setup(ok(), { me: meWithPermissions({ 'agency.list': 'network' }) });
    mountApp(`/inmuebles/${ID}`);
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
  });

  it('un 500 ofrece reintentar', async () => {
    let fail = true;
    setup(() => (fail ? problem(500, 'internal')() : ok()()));
    mountApp(`/inmuebles/${ID}`);
    const alert = await screen.findByRole('alert');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: es.states.retry }));
    await loaded();
  });

  it('un estado desconocido se muestra crudo y la ficha no se rompe', async () => {
    setup(ok({ status: 'archived' }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(within(await region(t.sections.summary)).getByText('archived')).toBeVisible();
  });
});

describe('ficha: ciclo de vida y encargos por rol', () => {
  const sale = { sale: true, lease: false };
  const A = t.actions;
  const M = es.properties.mandates;
  const first = detail.mandates[0] as unknown as { allowedActions: object };
  const lifecycleNames = [A.publish, A.resume, A.reserve, A.cancelReservation, A.suspend, A.close];
  const ownerActions = {
    ...detail.allowedActions,
    linkMandate: true,
    publish: sale,
    resume: sale,
    reserve: sale,
    cancelReservation: sale,
    suspend: sale,
    close: sale,
  };
  const mandate = (mine: boolean, flags: { terminate: boolean; updatePrivateTerms: boolean }) => ({
    ...first,
    ...detail.mandates[0],
    mine,
    active: true,
    allowedActions: flags,
  });
  const button = (name: string | RegExp) => screen.queryByRole('button', { name });
  const mandateButtons = () => ({
    link: button(A.linkMandate),
    extend: button(new RegExp(`^${M.extend.action}`)),
    terminate: button(new RegExp(`^${M.terminate.action}`)),
    terms: button(new RegExp(`^(${M.privateTerms.add}|${M.privateTerms.edit})`)),
  });

  it('solo lectura: sin botones de ciclo de vida ni de encargos', async () => {
    setup(ok({ mandates: [mandate(false, { terminate: false, updatePrivateTerms: false })] }));
    mountApp(`/inmuebles/${ID}?tab=mandates`);
    await loaded();
    await region(t.sections.mandates);
    for (const name of lifecycleNames) expect(button(name)).not.toBeInTheDocument();
    for (const found of Object.values(mandateButtons())) expect(found).not.toBeInTheDocument();
  });

  it('agencia dueña: ve todas las acciones del ciclo de vida', async () => {
    setup(ok({ allowedActions: ownerActions }));
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    for (const name of lifecycleNames) {
      expect(await screen.findByRole('button', { name })).toBeEnabled();
    }
  });

  it('agencia dueña: ve vincular, prorrogar, terminar y condiciones en Encargos', async () => {
    setup(
      ok({
        allowedActions: ownerActions,
        mandates: [mandate(true, { terminate: true, updatePrivateTerms: true })],
      }),
    );
    mountApp(`/inmuebles/${ID}?tab=mandates`);
    await loaded();
    await region(t.sections.mandates);
    for (const found of Object.values(mandateButtons())) expect(found).toBeInTheDocument();
  });

  it('encargo ajeno: se ve la tarjeta pero ninguna acción', async () => {
    setup(ok({ mandates: [mandate(false, { terminate: false, updatePrivateTerms: false })] }));
    mountApp(`/inmuebles/${ID}?tab=mandates`);
    await loaded();
    const mandates = within(await region(t.sections.mandates));
    expect(mandates.getByRole('article')).toBeVisible();
    for (const found of Object.values(mandateButtons())) expect(found).not.toBeInTheDocument();
  });

  it('admin del MLS: termina el encargo ajeno pero no lo prorroga', async () => {
    setup(ok({ mandates: [mandate(false, { terminate: true, updatePrivateTerms: false })] }));
    mountApp(`/inmuebles/${ID}?tab=mandates`);
    await loaded();
    await region(t.sections.mandates);
    const found = mandateButtons();
    expect(found.terminate).toBeInTheDocument();
    expect(found.extend).not.toBeInTheDocument();
  });
});
