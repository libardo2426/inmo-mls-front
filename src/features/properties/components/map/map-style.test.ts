import { describe, expect, it } from 'vitest';
import { circlePolygon, MAP_STYLE_URL, metersToPixelsExpression } from './map-style';

describe('map-style', () => {
  it('usa el estilo de OpenFreeMap', () => {
    expect(MAP_STYLE_URL).toBe('https://tiles.openfreemap.org/styles/liberty');
  });
  it('el radio en píxeles es una interpolación exponencial por zoom', () => {
    const expr = metersToPixelsExpression(250);
    expect(expr.slice(0, 3)).toEqual(['interpolate', ['exponential', 2], ['zoom']]);
    expect(expr[3]).toBe(0);
    expect(expr[5]).toBe(22);
  });
  it('el polígono del radio es un anillo cerrado alrededor del centro', () => {
    const feature = circlePolygon(6.2, -75.5, 1000, 8);
    const ring = feature.geometry.coordinates[0] ?? [];
    expect(ring).toHaveLength(9);
    expect(ring[0]).toEqual(ring[8]);
    const east = ring[0] ?? [0, 0];
    expect(east[1]).toBeCloseTo(6.2, 5);
    expect(east[0]).toBeGreaterThan(-75.5);
  });
});
