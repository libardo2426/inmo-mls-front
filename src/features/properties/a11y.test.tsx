import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { es } from '@/lib/i18n/es';
import {
  brokerMeFixture,
  propertyDefinitionsFixture,
  propertyDetailFixture,
  propertyListItemFixture,
  propertyTypesFixture,
  readyPhotoFixture,
} from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

// El mapa real necesita WebGL: aquí se usa el doble de `src/test/map-double.tsx`.
vi.mock('./components/map/PropertyMap', async () => await import('@/test/map-double'));

const ME = brokerMeFixture({
  permissions: { 'property.read': 'network', 'property_report.create': 'own' },
});
const base = propertyDetailFixture();
const ID = base.id;
const photo = (n: number) => ({
  id: `0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c0${String(n)}`,
  kind: 'photo',
  position: n,
  width: 800,
  height: 600,
  variants: [{ width: 320, url: `https://cdn.test/${String(n)}.jpg` }],
});
const doc = base.documents[0];
const detail = propertyDetailFixture({
  media: { ...base.media, photos: [photo(1), photo(2)] },
  documents: [
    doc,
    { ...doc, id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b05', fileName: 'catastro.pdf' },
  ],
});

function setup() {
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(ME)),
    http.get('*/v1/properties', () =>
      HttpResponse.json({ items: [propertyListItemFixture()], nextCursor: null }),
    ),
    http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(detail)),
    http.get('*/v1/property-types', () => HttpResponse.json({ items: [] })),
    http.get('*/v1/property-types/:code/definitions', () =>
      HttpResponse.json({ propertyType: { code: 'apartment', label: 'Apartamento' }, groups: [] }),
    ),
    http.get('*/v1/territory/units/co/:level', () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
}

const loaded = () =>
  screen.findByRole('heading', { level: 1, name: '50C-1557984' }, { timeout: 20_000 });
const t = es.properties.detail;

describe('accesibilidad de inmuebles', () => {
  it('búsqueda: un solo h1, filtros con nombre y tarjetas como enlaces con el identificador', async () => {
    setup();
    mountApp('/inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('searchbox', { name: es.properties.search.query })).toBeVisible();
    expect(screen.getByRole('combobox', { name: es.properties.search.sort })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: es.properties.search.filters }));
    const form = within(screen.getByRole('form', { name: es.properties.search.filters }));
    for (const control of [
      ...form.getAllByRole('combobox'),
      ...form.getAllByRole('spinbutton'),
      ...form.getAllByRole('textbox'),
    ]) {
      expect(control, control.outerHTML).toHaveAccessibleName();
    }
    for (const button of form.getAllByRole('button')) {
      expect(button, button.outerHTML).toHaveAccessibleName();
    }
  }, 30_000);

  it('Mis inmuebles: un solo h1', async () => {
    setup();
    mountApp('/mis-inmuebles');
    await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  }, 30_000);

  it('ficha: un solo h1, pestañas navegables con flechas y miniaturas con nombre', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: t.gallery.show(1, 2) })).toBeVisible();
    expect(screen.getByRole('button', { name: t.gallery.show(2, 2) })).toBeVisible();
    screen.getByRole('tab', { name: t.tabs.details }).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: t.tabs.history })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.getByRole('list', { name: t.history.caption })).toBeVisible();
  }, 30_000);

  it('documentos: cada botón Descargar tiene un nombre único', async () => {
    setup();
    mountApp(`/inmuebles/${ID}?tab=documents`);
    await loaded();
    expect(
      screen.getByRole('button', { name: t.documents.downloadFor('escritura.pdf') }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: t.documents.downloadFor('catastro.pdf') }),
    ).toBeVisible();
  }, 30_000);

  it('reporte: diálogo con nombre, campos con etiqueta y foco devuelto al cerrar', async () => {
    setup();
    mountApp(`/inmuebles/${ID}`);
    await loaded();
    const opener = screen.getByRole('button', { name: es.properties.report.open });
    await userEvent.click(opener);
    const dialog = within(await screen.findByRole('dialog', { name: es.properties.report.title }));
    expect(dialog.getByRole('combobox', { name: es.properties.report.reason })).toBeVisible();
    expect(dialog.getByRole('textbox', { name: es.properties.report.message })).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: es.properties.report.cancel }));
    await waitFor(() => expect(opener).toHaveFocus());
  }, 30_000);
});

describe('accesibilidad del alta y la edición', () => {
  const WAIT = { timeout: 20_000 };
  const DUPLICATE = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a62';
  const EDITOR = brokerMeFixture({
    permissions: { 'property.read': 'network', 'property.create': 'agency' },
  });
  const allowed = {
    ...base.allowedActions,
    update: true,
    manageMedia: true,
    manageDocuments: true,
    setListPrice: { sale: true, lease: false },
    setOfferedCommission: { sale: true, lease: false },
  };
  const photos = [1, 2, 3].map((n) =>
    readyPhotoFixture({
      id: `0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5d0${String(n)}`,
      position: n - 1,
      variants: [{ width: 320, url: `https://cdn.test/${String(n)}.jpg` }],
    }),
  );

  function backend() {
    server.use(
      http.get('*/v1/me', () => HttpResponse.json(EDITOR)),
      http.get(`*/v1/properties/${ID}`, () =>
        HttpResponse.json(
          propertyDetailFixture({
            allowedActions: allowed,
            media: { ...base.media, photos, pending: [] },
            documents: [{ ...base.documents[0], allowedActions: { remove: true } }],
          }),
        ),
      ),
      http.get('*/v1/property-types', () => HttpResponse.json(propertyTypesFixture())),
      http.get('*/v1/property-types/:code/definitions', () =>
        HttpResponse.json(propertyDefinitionsFixture()),
      ),
      http.get('*/v1/territory/units/co/:level', () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
    );
  }
  const title = () =>
    screen.findByRole('heading', { level: 1, name: es.properties.edit.title('50C-1557984') }, WAIT);

  it('asistente: un h1, navegación de pasos con nombre y cada campo con etiqueta', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    await screen.findByRole('heading', { level: 1, name: es.properties.form.title }, WAIT);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const steps = screen.getByRole('navigation', { name: es.properties.form.stepsLabel });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    const main = within(screen.getByRole('main'));
    for (const control of [...main.getAllByRole('textbox'), ...main.getAllByRole('combobox')]) {
      expect(control, control.outerHTML).toHaveAccessibleName();
    }
  }, 30_000);

  it('asistente con errores: el campo inválido queda marcado y con foco', async () => {
    backend();
    mountApp('/inmuebles/nuevo');
    await screen.findByRole('heading', { level: 1, name: es.properties.form.title }, WAIT);
    await userEvent.click(screen.getByRole('button', { name: es.properties.form.next }));
    await waitFor(() => {
      const invalid = screen
        .getAllByRole('textbox')
        .filter((el) => el.getAttribute('aria-invalid') === 'true');
      expect(invalid.length).toBeGreaterThan(0);
      for (const control of invalid) expect(control).toHaveAccessibleDescription();
    });
  }, 30_000);

  it('edición: pestañas con nombre, una por sección permitida, y los campos con etiqueta', async () => {
    backend();
    mountApp(`/inmuebles/${ID}/editar`);
    await title();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const tabs = within(screen.getByRole('tablist', { name: es.properties.edit.sectionsLabel }));
    expect(tabs.getAllByRole('tab')).toHaveLength(4);
    for (const control of within(screen.getByRole('tabpanel')).getAllByRole('textbox')) {
      expect(control, control.outerHTML).toHaveAccessibleName();
    }
  }, 30_000);

  it('rejilla de fotos: lista con nombre, un asa y un menú con nombre por foto, y diálogo de eliminar con nombre', async () => {
    backend();
    mountApp(`/inmuebles/${ID}/editar?seccion=fotos`);
    await title();
    const grid = await screen.findByRole('list', { name: es.properties.media.photos }, WAIT);
    expect(within(grid).getAllByRole('listitem')).toHaveLength(3);
    for (let n = 1; n <= 3; n += 1) {
      expect(screen.getByRole('button', { name: es.properties.media.handle(n) })).toBeVisible();
      expect(
        screen.getByRole('button', { name: es.properties.media.itemActions(n) }),
      ).toBeVisible();
    }
    await userEvent.click(screen.getByRole('button', { name: es.properties.media.itemActions(1) }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: es.properties.media.delete }),
    );
    const dialog = await screen.findByRole('dialog', { name: es.properties.media.deleteTitle });
    expect(dialog).toHaveAccessibleDescription(es.properties.media.deleteDescription);
  }, 30_000);

  it('documentos: botones de descargar y eliminar con nombre único y diálogo con nombre', async () => {
    backend();
    mountApp(`/inmuebles/${ID}/editar?seccion=documentos`);
    await title();
    const name = base.documents[0]?.fileName ?? '';
    expect(
      await screen.findByRole(
        'button',
        { name: es.properties.documentsEdit.deleteFor(name) },
        WAIT,
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: t.documents.downloadFor(name) })).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: es.properties.documentsEdit.deleteFor(name) }),
    );
    expect(
      await screen.findByRole('dialog', { name: es.properties.documentsEdit.deleteTitle }),
    ).toBeVisible();
  }, 30_000);

  it('aviso de duplicados: región con estado, enlaces con nombre único y botón para descartar', async () => {
    backend();
    const search = `?seccion=datos&duplicados=${encodeURIComponent(JSON.stringify([DUPLICATE]))}`;
    mountApp(`/inmuebles/${ID}/editar${search}`);
    await title();
    const alert = await screen.findByRole('status', {
      name: (_, element) =>
        element.textContent?.includes(es.properties.edit.duplicates.title) === true,
    });
    expect(
      within(alert).getByRole('link', { name: es.properties.edit.duplicates.view(1) }),
    ).toHaveAttribute('href', `/inmuebles/${DUPLICATE}`);
    expect(
      within(alert).getByRole('button', { name: es.properties.edit.duplicates.dismiss }),
    ).toBeVisible();
  }, 30_000);
});

describe('accesibilidad del ciclo de vida y los encargos', () => {
  const WAIT = { timeout: 20_000 };
  const L = es.properties.lifecycle;
  const M = es.properties.mandates;
  const A = t.actions;
  const sale = { sale: true, lease: false };
  const first = base.mandates[0] as unknown as Record<string, unknown>;
  const OWNER = brokerMeFixture({
    permissions: { 'property.read': 'network', 'agency.list': 'network' },
  });
  const full = propertyDetailFixture({
    allowedActions: {
      ...base.allowedActions,
      linkMandate: true,
      publish: sale,
      suspend: sale,
      close: sale,
    },
    mandates: [
      {
        ...first,
        mine: true,
        active: true,
        allowedActions: { terminate: true, updatePrivateTerms: true },
      },
    ],
  });

  function setupOwner() {
    server.use(
      http.get('*/v1/me', () => HttpResponse.json(OWNER)),
      http.get(`*/v1/properties/${ID}`, () => HttpResponse.json(full)),
      http.get('*/v1/agencies', () => HttpResponse.json({ items: [], nextCursor: null })),
      http.get('*/v1/property-types/:code/definitions', () =>
        HttpResponse.json({
          propertyType: { code: 'apartment', label: 'Apartamento' },
          groups: [],
        }),
      ),
      http.get('*/v1/territory/units/co/:level', () =>
        HttpResponse.json({ items: [], nextCursor: null }),
      ),
    );
  }

  async function dialogFlow(opener: HTMLElement, name: string) {
    await userEvent.click(opener);
    const dialog = await screen.findByRole('dialog', { name });
    for (const control of [
      ...within(dialog).queryAllByRole('textbox'),
      ...within(dialog).queryAllByRole('combobox'),
    ]) {
      expect(control, control.outerHTML).toHaveAccessibleName();
    }
    await userEvent.click(within(dialog).getByRole('button', { name: L.cancel }));
    await waitFor(() => expect(opener).toHaveFocus());
  }

  it('panel: cada botón tiene nombre y los diálogos devuelven el foco', async () => {
    setupOwner();
    mountApp(`/inmuebles/${ID}`);
    await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, WAIT);
    const summary = within(await screen.findByRole('region', { name: t.sections.summary }));
    for (const button of summary.getAllByRole('button')) {
      expect(button, button.outerHTML).toHaveAccessibleName();
    }
    await dialogFlow(summary.getByRole('button', { name: A.suspend }), L.titles.suspend);
    await dialogFlow(summary.getByRole('button', { name: A.close }), L.titles.close);
  }, 40_000);

  it('cierre: el selector de colaboradora y los campos tienen etiqueta', async () => {
    setupOwner();
    mountApp(`/inmuebles/${ID}`);
    await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: A.close }));
    const dialog = within(await screen.findByRole('dialog', { name: L.titles.close }));
    expect(dialog.getByLabelText(new RegExp(L.close.price))).toBeVisible();
    expect(dialog.getByLabelText(new RegExp(L.close.closedOn))).toBeVisible();
    expect(dialog.getByRole('button', { name: new RegExp(L.close.collaborator) })).toBeVisible();
  }, 40_000);

  it('encargos: tarjetas con título, botones con nombre único y diálogos que devuelven el foco', async () => {
    setupOwner();
    mountApp(`/inmuebles/${ID}?tab=mandates`);
    await screen.findByRole('heading', { level: 1, name: '50C-1557984' }, WAIT);
    const mandates = within(await screen.findByRole('region', { name: t.sections.mandates }));
    const card = within(mandates.getByRole('article'));
    expect(card.getByRole('heading', { level: 3 })).toBeVisible();
    for (const button of mandates.getAllByRole('button')) {
      expect(button, button.outerHTML).toHaveAccessibleName();
    }
    await dialogFlow(mandates.getByRole('button', { name: A.linkMandate }), M.link.title);
    await dialogFlow(
      card.getByRole('button', { name: new RegExp(`^${M.extend.action}`) }),
      M.extend.title,
    );
    await dialogFlow(
      card.getByRole('button', { name: new RegExp(`^${M.terminate.action}`) }),
      M.terminate.title,
    );
    await dialogFlow(
      card.getByRole('button', { name: new RegExp(`^${M.privateTerms.add}`) }),
      M.privateTerms.title,
    );
  }, 60_000);
});

describe('accesibilidad de la vista de mapa', () => {
  it('el selector de vista, el mapa y sus controles tienen nombre accesible', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    const group = await screen.findByRole(
      'group',
      { name: es.properties.map.viewLabel },
      { timeout: 20_000 },
    );
    expect(within(group).getByRole('button', { name: es.properties.map.view.map })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(group).getByRole('button', { name: es.properties.map.view.list }),
    ).toHaveAttribute('aria-pressed', 'false');
    const region = await screen.findByRole('region', { name: /Mapa de inmuebles/ });
    for (const control of within(region).getAllByRole('button')) {
      expect(control).toHaveAccessibleName();
    }
    expect(screen.getByRole('status')).toHaveTextContent(es.properties.map.count(1));
  }, 30_000);

  it('todo se alcanza con Tab y el mapa no atrapa el foco', async () => {
    setup();
    mountApp('/inmuebles?vista=mapa');
    await screen.findByRole('region', { name: /Mapa de inmuebles/ }, { timeout: 20_000 });
    await screen.findByRole('link', { name: /50C-1557984/ });
    const seen = new Set<Element>();
    for (let i = 0; i < 40; i += 1) {
      await userEvent.tab();
      seen.add(document.activeElement ?? document.body);
    }
    const names = [...seen].map((el) => el.textContent ?? '');
    expect(names.some((text) => text.includes('doble: buscar zona'))).toBe(true);
    expect(names.some((text) => text.includes('50C-1557984'))).toBe(true);
    // Salió del mapa y siguió recorriendo la página.
    expect(seen.size).toBeGreaterThan(8);
  }, 30_000);
});
