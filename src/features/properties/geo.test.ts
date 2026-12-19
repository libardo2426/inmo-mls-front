import { describe, expect, it } from 'vitest';
import { propertyListItemFixture } from '@/test/fixtures';
import {
  classifyLocations,
  formatBbox,
  formatNear,
  parseBbox,
  parseNear,
  RADII,
  type LocatedItem,
} from './geo';

const item = (over: Record<string, unknown>) =>
  propertyListItemFixture(over) as unknown as LocatedItem;

describe('bbox', () => {
  it('formatea con 5 decimales', () => {
    expect(formatBbox({ minLon: -75.123456789, minLat: 6.1, maxLon: -75.0, maxLat: 6.3 })).toBe(
      '-75.12346,6.1,-75,6.3',
    );
  });
  it('un área diminuta que iguala min y max tras redondear no da bbox', () => {
    expect(formatBbox({ minLon: 1.000001, minLat: 1, maxLon: 1.000002, maxLat: 2 })).toBeNull();
    expect(formatBbox({ minLon: 1, minLat: 2, maxLon: 3, maxLat: 2 })).toBeNull();
  });
  it('parsea una caja válida, normalizada a 5 decimales', () => {
    expect(parseBbox('-75.5,6.1,-75.4,6.3')).toEqual({
      minLon: -75.5,
      minLat: 6.1,
      maxLon: -75.4,
      maxLat: 6.3,
    });
  });
  it.each([
    ['3 partes', '1,2,3'],
    ['5 partes', '1,2,3,4,5'],
    ['no numérico', 'a,b,c,d'],
    ['vacío', ''],
    ['min >= max en lon', '5,1,5,2'],
    ['min >= max en lat', '1,5,2,5'],
    ['lon fuera de rango', '-181,0,10,1'],
    ['lat fuera de rango', '0,-91,10,1'],
    ['no es texto', 42],
    ['infinito', 'Infinity,0,1,1'],
  ])('rechaza %s', (_, value) => {
    expect(parseBbox(value)).toBeUndefined();
  });
});

describe('near', () => {
  it('formatea lat,lon con 5 decimales', () => {
    expect(formatNear({ lat: 6.2442031, lon: -75.5812119 })).toBe('6.2442,-75.58121');
  });
  it('parsea un punto válido', () => {
    expect(parseNear('6.2,-75.5')).toEqual({ lat: 6.2, lon: -75.5 });
  });
  it.each(['6.2', '1,2,3', 'x,y', '91,0', '0,181', '', 7])('rechaza %s', (value) => {
    expect(parseNear(value)).toBeUndefined();
  });
  it('los radios permitidos', () => {
    expect(RADII).toEqual([500, 1000, 2000, 5000, 10000]);
  });
});

describe('classifyLocations', () => {
  const items = [
    item({ id: 'e1', addressVisibility: 'exact', location: { latitude: 6.2, longitude: -75.5 } }),
    item({ id: 'e2', addressVisibility: 'exact', location: { latitude: 6.3, longitude: -75.6 } }),
    item({
      id: 'a1',
      addressVisibility: 'approximate',
      location: { latitude: 6.0, longitude: -75.0 },
    }),
    item({
      id: 'a2',
      addressVisibility: 'approximate',
      location: { latitude: 6.0, longitude: -75.0 },
    }),
    item({
      id: 'a3',
      addressVisibility: 'approximate',
      location: { latitude: 7.0, longitude: -74.0 },
    }),
    item({ id: 'h1', addressVisibility: 'hidden', location: null }),
  ];
  it('separa exactos, aproximados agrupados por punto idéntico y ocultos', () => {
    const result = classifyLocations(items);
    expect(result.exact.features).toHaveLength(2);
    expect(result.exact.features.map((f) => f.properties.id)).toEqual(['e1', 'e2']);
    expect(result.exact.features[0]?.geometry.coordinates).toEqual([-75.5, 6.2]);
    expect(result.approximate).toHaveLength(2);
    expect(result.approximate[0]).toEqual({ lat: 6.0, lon: -75.0, ids: ['a1', 'a2'] });
    expect(result.hiddenCount).toBe(1);
  });
  it('un exacto sin ubicación cuenta como oculto', () => {
    expect(
      classifyLocations([item({ addressVisibility: 'exact', location: null })]).hiddenCount,
    ).toBe(1);
  });
  it('lista vacía', () => {
    expect(classifyLocations([])).toEqual({
      exact: { type: 'FeatureCollection', features: [] },
      approximate: [],
      hiddenCount: 0,
    });
  });
});
