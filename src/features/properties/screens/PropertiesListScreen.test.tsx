import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { agencySummaryFixture, meWithPermissions, propertyListItemFixture } from '@/test/fixtures';
import { mountApp } from '@/test/mount';
import { server } from '@/test/server';

const AGENCY_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';
const READER = meWithPermissions({ 'property.read': 'network', 'agency.list': 'network' });
const t = es.properties.search;

type Item = ReturnType<typeof propertyListItemFixture>;

function setup({
  me = READER,
  respond = () => page([propertyListItemFixture()]),
}: { me?: typeof READER; respond?: (url: URL) => Response | Promise<Response> } = {}) {
  const seen: URL[] = [];
  const agencyRequests: URL[] = [];
  server.use(
    http.get('*/v1/me', () => HttpResponse.json(me)),
    http.get('*/v1/properties', ({ request }) => {
      const url = new URL(request.url);
      seen.push(url);
      return respond(url);
    }),
    http.get('*/v1/property-types', () =>
      HttpResponse.json({
        items: [
          { code: 'apartment', label: 'Apartamento' },
          { code: 'house', label: 'Casa' },
        ],
      }),
    ),
    http.get('*/v1/agencies', ({ request }) => {
      agencyRequests.push(new URL(request.url));
      return HttpResponse.json({
        items: [
          agencySummaryFixture({ id: AGENCY_ID, tradeName: 'Inmobiliaria Demo', status: 'active' }),
        ],
        nextCursor: null,
      });
    }),
    http.get('*/v1/territory/units/co/municipality', () =>
      HttpResponse.json({
        items: [{ code: '05001', name: 'Medellín', level: 'municipality', parentCode: '05' }],
        nextCursor: null,
      }),
    ),
    http.get('*/v1/territory/units/co/department', () =>
      HttpResponse.json({
        items: [{ code: '05', name: 'Antioquia', level: 'department', parentCode: null }],
        nextCursor: null,
      }),
    ),
  );
  return { seen, agencyRequests };
}

const page = (items: Item[], nextCursor: string | null = null) =>
  HttpResponse.json({ items, nextCursor });
const empty = () => page([]);
const problem = (status: number, code: string) =>
  HttpResponse.json(
    { title: 'Falló', status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );

const card = () => screen.findByRole('link', { name: /50C-1557984/ });
const openFilters = async () =>
  userEvent.click(await screen.findByRole('button', { name: t.filters }));

describe('búsqueda de inmuebles', () => {
  it('muestra una tarjeta con precio, tipo, municipio, habitaciones, baños, área y estado, enlazada a la ficha', async () => {
    setup();
    mountApp('/inmuebles');
    // Primer test del archivo: además de pintar, carga y compila el chunk perezoso de la ruta.
    const link = await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining(`/inmuebles/${propertyListItemFixture().id}`),
    );
    const content = within(link);
    expect(content.getByText(/350\.000\.000,00/)).toBeInTheDocument();
    expect(content.getByText('Apartamento')).toBeInTheDocument();
    expect(await content.findByText('Medellín, Antioquia')).toBeInTheDocument();
    expect(content.getByText(t.bedrooms('3'))).toBeInTheDocument();
    expect(content.getByText(t.bathrooms('2'))).toBeInTheDocument();
    expect(content.getByText('85,5 m²')).toBeInTheDocument();
    expect(content.getByText(es.properties.status.active)).toBeInTheDocument();
  }, 30_000);

  it('mientras carga muestra el estado de carga y ninguna tarjeta', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    setup({
      respond: async () => {
        await gate;
        return empty();
      },
    });
    mountApp('/inmuebles');
    expect(await screen.findByRole('status', { name: es.states.loading })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /50C-1557984/ })).not.toBeInTheDocument();
    release();
    await screen.findByText(es.properties.list.emptyTitle);
  });

  it('sin coverPhotoUrl muestra el marcador sin foto', async () => {
    setup();
    mountApp('/inmuebles');
    expect(within(await card()).getByText(t.noPhoto)).toBeInTheDocument();
  });

  it('si la imagen dispara error muestra el marcador sin foto', async () => {
    setup({
      respond: () => page([propertyListItemFixture({ coverPhotoUrl: 'https://cdn.test/1.jpg' })]),
    });
    mountApp('/inmuebles');
    const link = await card();
    const img = link.querySelector('img');
    expect(img).toHaveAttribute('src', 'https://cdn.test/1.jpg');
    fireEvent.error(img as HTMLImageElement);
    expect(await within(link).findByText(t.noPhoto)).toBeInTheDocument();
    expect(link.querySelector('img')).toBeNull();
  });

  it('pinta la dirección cuando llega', async () => {
    setup();
    mountApp('/inmuebles');
    expect(within(await card()).getByText('Calle 1 # 2-3')).toBeInTheDocument();
  });

  it('con address null la tarjeta no pinta dirección ni marcador de dato vacío', async () => {
    setup({
      respond: () =>
        page([propertyListItemFixture({ address: null, addressVisibility: 'approximate' })]),
    });
    mountApp('/inmuebles');
    const link = await card();
    expect(within(link).queryByText('Calle 1 # 2-3')).not.toBeInTheDocument();
    expect(within(link).queryByText('—')).not.toBeInTheDocument();
  });

  it('un estado y un tipo desconocidos se muestran crudos', async () => {
    setup({
      respond: () => page([propertyListItemFixture({ status: 'raro', propertyType: 'castillo' })]),
    });
    mountApp('/inmuebles');
    const link = await card();
    expect(within(link).getByText('raro')).toBeInTheDocument();
    expect(within(link).getByText('castillo')).toBeInTheDocument();
  });

  it('abre sin filtros y con limit=24', async () => {
    const { seen } = setup({ respond: empty });
    mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    expect(Object.fromEntries(seen[0]?.searchParams ?? [])).toEqual({ limit: '24' });
  });

  it('una URL con combinaciones que el backend rechaza carga sin ellas', async () => {
    const { seen } = setup({ respond: empty });
    mountApp('/inmuebles?priceMin=100&sort=relevance&q=a&bedroomsMin=5&bedroomsMax=2');
    await screen.findByText(es.properties.list.emptyTitle);
    expect(Object.fromEntries(seen[0]?.searchParams ?? [])).toEqual({
      limit: '24',
      bedroomsMin: '5',
    });
  });

  it('buscar por texto escribe q en la URL', async () => {
    const { seen } = setup({ respond: empty });
    const { history } = mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await userEvent.type(screen.getByRole('searchbox', { name: t.query }), 'balcón{Enter}');
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('q')).toBe('balcón'));
    expect(history.location.search).toContain('q=');
  });

  it('el rango de precio está deshabilitado hasta elegir operación', async () => {
    setup({ respond: empty });
    mountApp('/inmuebles');
    await openFilters();
    const min = screen.getByRole('textbox', { name: t.priceMin });
    expect(min).toBeDisabled();
    await userEvent.click(screen.getByRole('combobox', { name: t.operation }));
    await userEvent.click(
      await screen.findByRole('option', { name: es.properties.detail.operations.sale }),
    );
    expect(min).toBeEnabled();
  });

  it('la opción Relevancia solo aparece con texto de búsqueda', async () => {
    setup({ respond: empty });
    const first = mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await userEvent.click(screen.getByRole('combobox', { name: t.sort }));
    await screen.findByRole('option', { name: t.sorts.published_asc });
    expect(screen.queryByRole('option', { name: t.sorts.relevance })).not.toBeInTheDocument();
    first.unmount();

    mountApp('/inmuebles?q=casa');
    await screen.findByText(es.properties.list.emptyTitle);
    await userEvent.click(screen.getByRole('combobox', { name: t.sort }));
    expect(await screen.findByRole('option', { name: t.sorts.relevance })).toBeInTheDocument();
  });

  it('aplicar filtros escribe la URL y quita el cursor', async () => {
    const { seen } = setup({ respond: empty });
    const { history } = mountApp('/inmuebles?cursor=abc');
    await screen.findByText(es.properties.list.emptyTitle);
    await openFilters();
    await userEvent.type(screen.getByRole('spinbutton', { name: t.bedroomsMin }), '2');
    await userEvent.click(screen.getByRole('button', { name: t.apply }));
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('bedroomsMin')).toBe('2'));
    expect(history.location.search).toContain('bedroomsMin=2');
    expect(history.location.search).not.toContain('cursor');
  });

  it('el precio se escribe en pesos y viaja en centavos', async () => {
    const { seen } = setup({ respond: empty });
    mountApp('/inmuebles?operation=sale');
    await screen.findByText(es.properties.list.emptyTitle);
    await openFilters();
    await userEvent.type(screen.getByRole('textbox', { name: t.priceMax }), '450000000');
    await userEvent.click(screen.getByRole('button', { name: t.apply }));
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('priceMax')).toBe('45000000000'));
  });

  it('limpiar deja solo el texto de búsqueda', async () => {
    const { seen } = setup({ respond: empty });
    mountApp('/inmuebles?q=casa&bedroomsMin=2&type=house');
    await screen.findByText(es.properties.list.emptyTitle);
    await openFilters();
    await userEvent.click(screen.getByRole('button', { name: t.clear }));
    await waitFor(() =>
      expect(Object.fromEntries(seen.at(-1)?.searchParams ?? [])).toEqual({
        limit: '24',
        q: 'casa',
      }),
    );
  });

  it('Siguiente escribe nextCursor en la URL; sin nextCursor no hay Siguiente', async () => {
    const { seen } = setup({
      respond: (url) =>
        url.searchParams.get('cursor') === 'c2'
          ? page([propertyListItemFixture({ uniqueIdentifier: 'SEGUNDA-2' })])
          : page([propertyListItemFixture()], 'c2'),
    });
    const { history } = mountApp('/inmuebles');
    await card();
    await userEvent.click(screen.getByRole('button', { name: t.next }));
    await screen.findByRole('link', { name: /SEGUNDA-2/ });
    expect(seen.at(-1)?.searchParams.get('cursor')).toBe('c2');
    expect(history.location.search).toContain('cursor=c2');
    expect(screen.queryByRole('button', { name: t.next })).not.toBeInTheDocument();
  });

  it('Anterior vuelve a la página previa', async () => {
    setup({
      respond: (url) =>
        url.searchParams.get('cursor') === 'c2'
          ? page([propertyListItemFixture({ uniqueIdentifier: 'SEGUNDA-2' })])
          : page([propertyListItemFixture()], 'c2'),
    });
    const { history } = mountApp('/inmuebles');
    await card();
    await userEvent.click(screen.getByRole('button', { name: t.next }));
    await screen.findByRole('link', { name: /SEGUNDA-2/ });
    await userEvent.click(screen.getByRole('button', { name: t.previous }));
    await card();
    expect(history.location.search).not.toContain('cursor');
  });

  it('con cursor y sin historia previa se ofrece Primera página', async () => {
    setup();
    const { history } = mountApp('/inmuebles?cursor=c9');
    await card();
    expect(screen.queryByRole('button', { name: t.previous })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.first }));
    await waitFor(() => expect(history.location.search).not.toContain('cursor'));
  });

  it('un 400 invalid_cursor quita el cursor con replace y muestra la primera página', async () => {
    setup({
      respond: (url) =>
        url.searchParams.has('cursor')
          ? problem(400, 'invalid_cursor')
          : page([propertyListItemFixture()]),
    });
    const { history } = mountApp('/inmuebles?cursor=viejo');
    await card();
    expect(history.location.search).not.toContain('cursor');
    expect(history.length).toBe(1);
  });

  it('sin agency.list no hay filtro de inmobiliaria y no se pide /v1/agencies', async () => {
    const { agencyRequests } = setup({
      me: meWithPermissions({ 'property.read': 'network' }),
      respond: empty,
    });
    mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await openFilters();
    expect(screen.queryByRole('combobox', { name: t.agency })).not.toBeInTheDocument();
    expect(agencyRequests).toHaveLength(0);
  });

  it('con agency.list se puede filtrar por inmobiliaria', async () => {
    const { seen } = setup({ respond: empty });
    mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    await openFilters();
    await userEvent.click(screen.getByRole('combobox', { name: t.agency }));
    await userEvent.click(await screen.findByRole('option', { name: 'Inmobiliaria Demo' }));
    await userEvent.click(screen.getByRole('button', { name: t.apply }));
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('agencyId')).toBe(AGENCY_ID));
  });

  it('vacío', async () => {
    setup({ respond: empty });
    mountApp('/inmuebles');
    expect(
      await screen.findByRole('heading', { name: es.properties.list.emptyTitle }),
    ).toBeVisible();
  });

  it('error con reintento', async () => {
    let fail = true;
    setup({ respond: () => (fail ? problem(500, 'internal') : empty()) });
    mountApp('/inmuebles');
    const alert = await screen.findByRole('alert');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: es.states.retry }));
    await screen.findByText(es.properties.list.emptyTitle);
  });

  it('un 403 del servidor muestra el estado sin acceso', async () => {
    setup({ respond: () => problem(403, 'forbidden') });
    mountApp('/inmuebles');
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
  });

  it('con property.read el menú tiene «Inmuebles» y la página un único h1', async () => {
    setup({ respond: empty });
    mountApp('/inmuebles');
    await screen.findByText(es.properties.list.emptyTitle);
    expect(screen.getByRole('link', { name: es.nav.properties })).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('sin property.read muestra ForbiddenState y el menú no tiene «Inmuebles»', async () => {
    setup({ me: meWithPermissions({ 'agency.list': 'network' }) });
    mountApp('/inmuebles');
    expect(await screen.findByText(es.states.forbiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: es.nav.properties })).not.toBeInTheDocument();
  });
});

describe('filtros: lo que no se puede aplicar se avisa', () => {
  function mount() {
    const { seen } = setup();
    mountApp('/inmuebles?operation=sale');
    return seen;
  }
  const openPanel = async () => {
    await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    await userEvent.click(screen.getByRole('button', { name: es.properties.search.filters }));
  };
  const apply = () =>
    userEvent.click(screen.getByRole('button', { name: es.properties.search.apply }));
  const e = es.properties.search.invalid;

  it('acepta el precio escrito con separador de miles', async () => {
    const seen = mount();
    await openPanel();
    await userEvent.type(
      screen.getByRole('textbox', { name: es.properties.search.priceMax }),
      '450.000.000',
    );
    await apply();
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('priceMax')).toBe('45000000000'));
  }, 30_000);

  it.each([
    ['priceMax', 'textbox', 'mucho', e.integer],
    ['bedroomsMin', 'spinbutton', '2.5', e.integer],
  ] as const)(
    '%s = %s muestra el error y no aplica',
    async (key, role, value, message) => {
      const seen = mount();
      await openPanel();
      const before = seen.length;
      await userEvent.type(screen.getByRole(role, { name: es.properties.search[key] }), value);
      await apply();
      expect(await screen.findByText(message)).toBeVisible();
      expect(seen).toHaveLength(before);
    },
    30_000,
  );

  it('máximo menor que mínimo muestra el error y no aplica', async () => {
    const seen = mount();
    await openPanel();
    const before = seen.length;
    await userEvent.type(
      screen.getByRole('spinbutton', { name: es.properties.search.bedroomsMin }),
      '5',
    );
    await userEvent.type(
      screen.getByRole('spinbutton', { name: es.properties.search.bedroomsMax }),
      '2',
    );
    await apply();
    expect(await screen.findByText(e.range)).toBeVisible();
    expect(seen).toHaveLength(before);
  }, 30_000);

  it('una búsqueda de una letra avisa que faltan caracteres', async () => {
    mount();
    await screen.findByRole('link', { name: /50C-1557984/ }, { timeout: 20_000 });
    await userEvent.type(
      screen.getByRole('searchbox', { name: es.properties.search.query }),
      'a{Enter}',
    );
    expect(await screen.findByText(e.query)).toBeVisible();
  }, 30_000);
});
