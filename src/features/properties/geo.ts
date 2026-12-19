/** Lógica geográfica pura de la vista de mapa: formato de la URL y clasificación de ubicaciones. */

export type Bbox = { minLon: number; minLat: number; maxLon: number; maxLat: number };
export type NearPoint = { lat: number; lon: number };

export const RADII = [500, 1000, 2000, 5000, 10000] as const;
export const DEFAULT_RADIUS = 1000;

const DECIMALS = 5;
const round = (value: number) => Number(value.toFixed(DECIMALS));
const inRange = (value: number, limit: number) => Math.abs(value) <= limit;

function numbers(value: unknown, count: number): number[] | undefined {
  if (typeof value !== 'string') return undefined;
  const parts = value.split(',');
  if (parts.length !== count) return undefined;
  const parsed = parts.map((part) => (part.trim() === '' ? NaN : Number(part)));
  return parsed.every(Number.isFinite) ? parsed : undefined;
}

/** `minLon,minLat,maxLon,maxLat` a 5 decimales; `null` si tras redondear min ≥ max o hay un valor fuera de rango. */
export function formatBbox(box: Bbox): string | null {
  const [minLon, minLat, maxLon, maxLat] = [box.minLon, box.minLat, box.maxLon, box.maxLat].map(
    round,
  );
  if (
    minLon === undefined ||
    minLat === undefined ||
    maxLon === undefined ||
    maxLat === undefined
  ) {
    return null;
  }
  if (minLon >= maxLon || minLat >= maxLat) return null;
  if (!inRange(minLon, 180) || !inRange(maxLon, 180)) return null;
  if (!inRange(minLat, 90) || !inRange(maxLat, 90)) return null;
  return `${minLon},${minLat},${maxLon},${maxLat}`;
}

/** Caja válida desde el texto de la URL; con las mismas reglas del backend. */
export function parseBbox(value: unknown): Bbox | undefined {
  const parts = numbers(value, 4);
  if (!parts) return undefined;
  const [minLon, minLat, maxLon, maxLat] = parts.map(round) as [number, number, number, number];
  const text = formatBbox({ minLon, minLat, maxLon, maxLat });
  return text === null ? undefined : { minLon, minLat, maxLon, maxLat };
}

export function formatNear(point: NearPoint): string {
  return `${round(point.lat)},${round(point.lon)}`;
}

export function parseNear(value: unknown): NearPoint | undefined {
  const parts = numbers(value, 2);
  if (!parts) return undefined;
  const [lat, lon] = parts.map(round) as [number, number];
  return inRange(lat, 90) && inRange(lon, 180) ? { lat, lon } : undefined;
}

/** Lo que se lee de un ítem del listado para dibujarlo. */
export type LocatedItem = {
  id: string;
  addressVisibility: string;
  location: { latitude: number; longitude: number } | null;
};

export type PointFeature = {
  type: 'Feature';
  properties: { id: string };
  geometry: { type: 'Point'; coordinates: [number, number] };
};
export type FeatureCollection = { type: 'FeatureCollection'; features: PointFeature[] };
export type ApproximateGroup = { lat: number; lon: number; ids: string[] };

export type Classified = {
  exact: FeatureCollection;
  approximate: ApproximateGroup[];
  hiddenCount: number;
};

/**
 * Separa los ítems por cómo se dibujan: `exact` como punto, `approximate` agrupados por punto
 * idéntico (comparten el centro de la celda) y el resto, sin ubicación pública, solo se cuenta.
 */
export function classifyLocations(items: readonly LocatedItem[]): Classified {
  const features: PointFeature[] = [];
  const groups = new Map<string, ApproximateGroup>();
  let hiddenCount = 0;
  for (const item of items) {
    const { location } = item;
    if (
      !location ||
      (item.addressVisibility !== 'exact' && item.addressVisibility !== 'approximate')
    ) {
      hiddenCount += 1;
      continue;
    }
    if (item.addressVisibility === 'exact') {
      features.push({
        type: 'Feature',
        properties: { id: item.id },
        geometry: { type: 'Point', coordinates: [location.longitude, location.latitude] },
      });
      continue;
    }
    const key = `${location.latitude},${location.longitude}`;
    const group = groups.get(key);
    if (group) group.ids.push(item.id);
    else groups.set(key, { lat: location.latitude, lon: location.longitude, ids: [item.id] });
  }
  return {
    exact: { type: 'FeatureCollection', features },
    approximate: [...groups.values()],
    hiddenCount,
  };
}
