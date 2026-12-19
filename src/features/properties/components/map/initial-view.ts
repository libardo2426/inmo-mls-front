import {
  classifyLocations,
  DEFAULT_RADIUS,
  parseBbox,
  parseNear,
  type Bbox,
  type NearPoint,
} from '../../geo';
import type { PropertyFilters } from '../../model';

export type InitialView =
  { bounds: Bbox } | { center: NearPoint; radiusM: number } | { world: true };

/**
 * Encuadre al abrir el mapa: la zona de la URL si hay; si no, los puntos de la página; sin puntos,
 * el mundo (el país no se fija en el código). Nunca devuelve una caja vacía.
 */
export function initialView(
  filters: Pick<PropertyFilters, 'bbox' | 'near' | 'radiusM'>,
  classified: ReturnType<typeof classifyLocations>,
): InitialView {
  const bounds = parseBbox(filters.bbox);
  if (bounds) return { bounds };
  const center = parseNear(filters.near);
  if (center && filters.radiusM !== undefined) return { center, radiusM: filters.radiusM };

  const coords: Array<[number, number]> = [
    ...classified.exact.features.map((f) => f.geometry.coordinates),
    ...classified.approximate.map((g): [number, number] => [g.lon, g.lat]),
  ];
  const [first] = coords;
  if (!first) return { world: true };
  const lons = coords.map(([lon]) => lon);
  const lats = coords.map(([, lat]) => lat);
  const box: Bbox = {
    minLon: Math.min(...lons),
    minLat: Math.min(...lats),
    maxLon: Math.max(...lons),
    maxLat: Math.max(...lats),
  };
  if (box.minLon === box.maxLon || box.minLat === box.maxLat) {
    return { center: { lat: first[1], lon: first[0] }, radiusM: DEFAULT_RADIUS };
  }
  return { bounds: box };
}
