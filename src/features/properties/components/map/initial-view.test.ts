import { describe, expect, it } from 'vitest';
import { classifyLocations, type LocatedItem } from '../../geo';
import { initialView } from './initial-view';

const at = (id: string, latitude: number, longitude: number): LocatedItem => ({
  id,
  addressVisibility: 'exact',
  location: { latitude, longitude },
});

describe('initialView', () => {
  const points = classifyLocations([at('a', 6, -75), at('b', 7, -74)]);

  it('con bbox en la URL encuadra esa caja', () => {
    expect(initialView({ bbox: '-75.5,6.1,-75.4,6.3' }, points)).toEqual({
      bounds: { minLon: -75.5, minLat: 6.1, maxLon: -75.4, maxLat: 6.3 },
    });
  });
  it('con near encuadra el centro y el radio', () => {
    expect(initialView({ near: '6.2,-75.5', radiusM: 2000 }, points)).toEqual({
      center: { lat: 6.2, lon: -75.5 },
      radiusM: 2000,
    });
  });
  it('sin zona encuadra la caja de los puntos', () => {
    expect(initialView({}, points)).toEqual({
      bounds: { minLon: -75, minLat: 6, maxLon: -74, maxLat: 7 },
    });
  });
  it('los aproximados también cuentan para la caja', () => {
    const only = classifyLocations([
      { id: 'x', addressVisibility: 'approximate', location: { latitude: 5, longitude: -70 } },
      at('y', 6, -71),
    ]);
    expect(initialView({}, only)).toEqual({
      bounds: { minLon: -71, minLat: 5, maxLon: -70, maxLat: 6 },
    });
  });
  it('un solo punto no da una caja vacía: se abre un entorno alrededor', () => {
    const view = initialView({}, classifyLocations([at('a', 6, -75)]));
    expect(view).toEqual({ center: { lat: 6, lon: -75 }, radiusM: 1000 });
  });
  it('sin puntos, vista mundial', () => {
    expect(initialView({}, classifyLocations([]))).toEqual({ world: true });
  });
});
