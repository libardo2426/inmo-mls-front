/** Teselas de OpenFreeMap (sin clave). Cambiar de proveedor es cambiar esta URL. */
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/** Radio con el que se dibuja un inmueble de ubicación aproximada (el backend usa celdas de 500 m). */
export const APPROXIMATE_RADIUS_M = 250;

export const MAP_COLORS = {
  exact: '#1d4ed8',
  exactStroke: '#ffffff',
  highlight: '#f59e0b',
  approximate: '#7c3aed',
  zone: '#0f766e',
} as const;

const EARTH_M_PER_PX_AT_ZOOM_0 = 78271.517;

/** Radio en píxeles de un círculo de `meters` metros: crece con el zoom y depende de la latitud. */
export function metersToPixelsExpression(meters: number): unknown[] {
  const perPixel = (zoom: number) => [
    '/',
    meters * 2 ** zoom,
    ['*', EARTH_M_PER_PX_AT_ZOOM_0, ['cos', ['*', ['get', 'lat'], Math.PI / 180]]],
  ];
  return ['interpolate', ['exponential', 2], ['zoom'], 0, perPixel(0), 22, perPixel(22)];
}

/** Polígono de un círculo geodésico aproximado, para dibujar el radio de «cerca de un punto». */
export function circlePolygon(lat: number, lon: number, radiusM: number, steps = 64) {
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    ring.push([lon + dLon * Math.cos(angle), lat + dLat * Math.sin(angle)]);
  }
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  };
}
