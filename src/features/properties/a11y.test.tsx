import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { brokerMeFixture, propertyDetailFixture, propertyListItemFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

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
    await userEvent.keyboard('{ArrowRight}');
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
