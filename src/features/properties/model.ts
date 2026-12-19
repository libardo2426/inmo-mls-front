import { MINOR_UNIT_DECIMALS } from './format-money';
import { formatBbox, formatNear, parseBbox, parseNear, RADII } from './geo';
import type { Tone } from '@/components/shared/StatusBadge';

export const PROPERTY_TYPES = [
  'apartment',
  'house',
  'lot',
  'retail',
  'office',
  'warehouse',
  'farm',
] as const;

export const PROPERTY_STATUSES = [
  'draft',
  'active',
  'reserved',
  'closed',
  'suspended',
  'withdrawn',
  'expired',
] as const;

export const OPERATIONS = ['sale', 'lease'] as const;
export const PROPERTY_SORTS = [
  'relevance',
  'published_desc',
  'published_asc',
  'price_asc',
  'price_desc',
] as const;

export type Operation = (typeof OPERATIONS)[number];
export type PropertySort = (typeof PROPERTY_SORTS)[number];

export type PropertyFilters = {
  q?: string;
  type?: string;
  status?: string;
  operation?: Operation;
  territory?: string;
  agency?: string;
  /** En unidades mayores (pesos); la API los pasa a centavos. */
  priceMin?: number;
  priceMax?: number;
  builtAreaMin?: number;
  builtAreaMax?: number;
  landAreaMin?: number;
  landAreaMax?: number;
  bedroomsMin?: number;
  bedroomsMax?: number;
  bathroomsMin?: number;
  bathroomsMax?: number;
  sort?: PropertySort;
  /** `minLon,minLat,maxLon,maxLat`; excluyente con `near`. */
  bbox?: string;
  /** `lat,lon`; va siempre con `radiusM`. */
  near?: string;
  radiusM?: number;
  cursor?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ROOMS = 1000;
const MAX_PRICE = Math.floor(Number.MAX_SAFE_INTEGER / 10 ** MINOR_UNIT_DECIMALS);

const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;

/** El router pasa cada valor de la URL por `JSON.parse`: `?q=123` llega como número. */
function text(value: unknown, min: number, max: number): string | undefined {
  const raw = typeof value === 'number' ? String(value) : value;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : undefined;
}

function numeric(value: unknown, max: number, integer: boolean): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    return undefined;
  }
  return integer && !Number.isInteger(value) ? undefined : value;
}

const RANGES = [
  ['price', MAX_PRICE, true],
  ['builtArea', Number.MAX_SAFE_INTEGER, false],
  ['landArea', Number.MAX_SAFE_INTEGER, false],
  ['bedrooms', MAX_ROOMS, true],
  ['bathrooms', MAX_ROOMS, true],
] as const;

/**
 * Filtros de la URL. Un valor inválido, o una combinación que el backend rechazaría (precio sin
 * operación, relevancia sin texto, mínimo mayor que máximo), se descarta en vez de llegar al backend.
 */
export function parsePropertyFilters(search: Record<string, unknown>): PropertyFilters {
  const filters: PropertyFilters = {};
  const q = text(search.q, 2, 200);
  if (q) filters.q = q;
  const type = typeof search.type === 'string' ? text(search.type, 1, 100) : undefined;
  if (type) filters.type = type;
  const status = oneOf(search.status, PROPERTY_STATUSES);
  if (status) filters.status = status;
  const operation = oneOf(search.operation, OPERATIONS);
  if (operation) filters.operation = operation;
  const territory = text(search.territory, 1, 100);
  if (territory) filters.territory = territory;
  if (typeof search.agency === 'string' && UUID.test(search.agency)) filters.agency = search.agency;

  for (const [name, max, integer] of RANGES) {
    if (name === 'price' && !operation) continue;
    const low = numeric(search[`${name}Min`], max, integer);
    const high = numeric(search[`${name}Max`], max, integer);
    if (low !== undefined) filters[`${name}Min`] = low;
    if (high !== undefined && (low === undefined || low <= high)) filters[`${name}Max`] = high;
  }

  const sort = oneOf(search.sort, PROPERTY_SORTS);
  if (sort && !(sort === 'relevance' && !q) && !(sort.startsWith('price_') && !operation)) {
    filters.sort = sort;
  }
  const box = parseBbox(search.bbox);
  const bbox = box ? formatBbox(box) : null;
  if (bbox) {
    filters.bbox = bbox;
  } else {
    // `bbox` y `near` son excluyentes en el backend; `near` solo vale con un radio permitido.
    const point = parseNear(search.near);
    const radius = (RADII as readonly unknown[]).includes(search.radiusM)
      ? (search.radiusM as number)
      : undefined;
    if (point && radius !== undefined) {
      filters.near = formatNear(point);
      filters.radiusM = radius;
    }
  }
  const cursor = text(search.cursor, 1, 512);
  if (cursor) filters.cursor = cursor;
  return filters;
}

/** Aplica un cambio de filtros. El cursor pertenece a la consulta anterior: se borra salvo que venga en el cambio. */
export function withFilterChange(
  current: PropertyFilters,
  patch: Partial<Record<keyof PropertyFilters, unknown>>,
): PropertyFilters {
  return parsePropertyFilters({ ...current, cursor: undefined, ...patch });
}

const STATUS_TONE: Record<(typeof PROPERTY_STATUSES)[number], Tone> = {
  draft: 'neutral',
  active: 'success',
  reserved: 'info',
  closed: 'neutral',
  suspended: 'danger',
  withdrawn: 'warning',
  expired: 'warning',
};

/** Tono del estado; uno nuevo del backend cae a `neutral`. */
export function propertyStatusTone(status: string): Tone {
  return (STATUS_TONE as Record<string, Tone>)[status] ?? 'neutral';
}

export const DETAIL_TABS = ['details', 'mandates', 'history', 'documents'] as const;
export type DetailTab = (typeof DETAIL_TABS)[number];

/** Search de la ficha: la pestaña abierta, de dónde se llegó y los filtros para volver. */
export type DetailSearch = PropertyFilters & { tab?: DetailTab; from?: 'mine' };

export function parseDetailSearch(search: Record<string, unknown>): DetailSearch {
  const tab = oneOf(search.tab, DETAIL_TABS);
  return {
    ...parsePropertyFilters(search),
    ...(tab ? { tab } : {}),
    ...(search.from === 'mine' ? { from: 'mine' as const } : {}),
  };
}
