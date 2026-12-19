import { describe, expect, it } from 'vitest';
import {
  parseDetailSearch,
  parsePropertyFilters,
  propertyStatusTone,
  withFilterChange,
} from './model';

const UUID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';

describe('parsePropertyFilters', () => {
  it('conserva los valores válidos', () => {
    expect(
      parsePropertyFilters({ type: 'house', status: 'active', agency: UUID, territory: '05001' }),
    ).toEqual({ type: 'house', status: 'active', agency: UUID, territory: '05001' });
  });

  it('descarta los inválidos', () => {
    expect(parsePropertyFilters({ status: 'raro', agency: 'x', territory: '' })).toEqual({});
  });

  it('el tipo acepta cualquier código de hasta 100 caracteres', () => {
    expect(parsePropertyFilters({ type: 'nuevo_tipo' })).toEqual({ type: 'nuevo_tipo' });
    expect(parsePropertyFilters({ type: 'x'.repeat(101) })).toEqual({});
  });

  it.each([
    ['precio sin operación', { priceMin: 100 }, {}],
    ['orden por precio sin operación', { sort: 'price_asc' }, {}],
    ['relevancia sin texto', { sort: 'relevance' }, {}],
    ['q de una letra', { q: 'a' }, {}],
    ['q se recorta', { q: '  casa ' }, { q: 'casa' }],
    ['mínimo > máximo', { bedroomsMin: 5, bedroomsMax: 2 }, { bedroomsMin: 5 }],
    ['negativos', { builtAreaMin: -1 }, {}],
    ['habitaciones no enteras', { bedroomsMin: 2.5 }, {}],
    ['habitaciones > 1000', { bedroomsMax: 1001 }, {}],
    ['operación inválida', { operation: 'swap' }, {}],
    ['municipio numérico', { territory: 11001 }, { territory: '11001' }],
    ['q numérico', { q: 123 }, { q: '123' }],
    [
      'precio que no cabe en centavos',
      { operation: 'sale', priceMax: Number.MAX_SAFE_INTEGER },
      { operation: 'sale' },
    ],
  ])('%s', (_, input, expected) => {
    expect(parsePropertyFilters(input)).toEqual(expected);
  });

  it('acepta un municipio numérico (el router convierte `?territory=11001` en número)', () => {
    expect(parsePropertyFilters({ territory: 11001 })).toEqual({ territory: '11001' });
  });

  it('descarta valores que no son texto', () => {
    expect(parsePropertyFilters({ type: 3, status: ['active'], agency: null })).toEqual({});
  });
});

describe('propertyStatusTone', () => {
  it('asigna tono a los estados conocidos', () => {
    expect(propertyStatusTone('active')).toBe('success');
    expect(propertyStatusTone('suspended')).toBe('danger');
  });
  it('un estado desconocido es neutro', () => {
    expect(propertyStatusTone('raro')).toBe('neutral');
  });
});

describe('withFilterChange', () => {
  it('cambiar un filtro borra el cursor', () => {
    expect(withFilterChange({ q: 'casa', cursor: 'abc' }, { bedroomsMin: 2 })).toEqual({
      q: 'casa',
      bedroomsMin: 2,
    });
  });
  it('quitar la operación borra precio y orden por precio', () => {
    expect(
      withFilterChange(
        { operation: 'sale', priceMax: 10, sort: 'price_asc' },
        { operation: undefined },
      ),
    ).toEqual({});
  });
  it('un cursor que viene en el cambio se conserva', () => {
    expect(withFilterChange({ q: 'casa' }, { cursor: 'c2' })).toEqual({ q: 'casa', cursor: 'c2' });
  });
});

describe('parseDetailSearch: pestaña de encargos', () => {
  it('conserva tab=mandates', () => {
    expect(parseDetailSearch({ tab: 'mandates' }).tab).toBe('mandates');
  });
});

describe('zona de búsqueda (bbox y near)', () => {
  it('conserva un bbox válido normalizado a 5 decimales', () => {
    expect(parsePropertyFilters({ bbox: '-75.5,6.1,-75.4,6.3' }).bbox).toBe('-75.5,6.1,-75.4,6.3');
    expect(parsePropertyFilters({ bbox: '-75.5000001,6.1,-75.4,6.3' }).bbox).toBe(
      '-75.5,6.1,-75.4,6.3',
    );
  });
  it('descarta un bbox inválido', () => {
    expect(parsePropertyFilters({ bbox: '5,1,5,2' }).bbox).toBeUndefined();
    expect(parsePropertyFilters({ bbox: 'x' }).bbox).toBeUndefined();
  });
  it('near y radiusM van juntos: uno sin el otro se descarta', () => {
    expect(parsePropertyFilters({ near: '6.2,-75.5', radiusM: 1000 })).toEqual({
      near: '6.2,-75.5',
      radiusM: 1000,
    });
    expect(parsePropertyFilters({ near: '6.2,-75.5' })).toEqual({});
    expect(parsePropertyFilters({ radiusM: 1000 })).toEqual({});
  });
  it('un radiusM fuera de los permitidos se descarta (y con él, near)', () => {
    expect(parsePropertyFilters({ near: '6.2,-75.5', radiusM: 700 })).toEqual({});
  });
  it('bbox y near a la vez: se queda bbox', () => {
    expect(
      parsePropertyFilters({ bbox: '-75.5,6.1,-75.4,6.3', near: '6.2,-75.5', radiusM: 1000 }),
    ).toEqual({ bbox: '-75.5,6.1,-75.4,6.3' });
  });
  it('cambiar la zona con withFilterChange borra el cursor y la zona contraria', () => {
    const current = parsePropertyFilters({ near: '6.2,-75.5', radiusM: 1000, cursor: 'c1' });
    expect(
      withFilterChange(current, {
        bbox: '-75.5,6.1,-75.4,6.3',
        near: undefined,
        radiusM: undefined,
      }),
    ).toEqual({
      bbox: '-75.5,6.1,-75.4,6.3',
    });
  });
});
