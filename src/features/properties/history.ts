import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from './api/property-detail-schema';
import { formatMinorAmount } from './format-money';

const NONE = es.properties.detail.history.none;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Texto de un valor del historial (`oldValue`/`newValue` llegan sin tipo). Nunca devuelve
 * `[object Object]`: lo que no se reconoce se muestra como «—».
 */
export function formatHistoryValue(
  field: string,
  value: unknown,
  locale: string,
  /** Moneda para los importes que el backend guardó sin ella (el precio del alta). */
  currencyFor: (operation: unknown) => string | undefined = () => undefined,
): string {
  if (value === null || value === undefined) return NONE;
  if (typeof value === 'string') {
    if (field === 'status') {
      return (es.properties.status as Record<string, string>)[value] ?? value;
    }
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (isRecord(value)) {
    if (field === 'status' && typeof value.status === 'string') {
      return formatHistoryValue(field, value.status, locale);
    }
    if (value.kind === 'percentage' && typeof value.basisPoints === 'number') {
      return `${new Intl.NumberFormat(locale).format(value.basisPoints / 100)} %`;
    }
    if (typeof value.amountMinor === 'string') {
      const currency =
        typeof value.currency === 'string' ? value.currency : currencyFor(value.operation);
      if (currency) return formatMinorAmount(value.amountMinor, currency, locale);
    }
    if (typeof value.name === 'string') return value.name;
  }
  return NONE;
}

/**
 * Nombre de la inmobiliaria `id`: primero entre las que trae la ficha (editora, encargos, cierre),
 * después en el directorio (solo quien tiene `agency.list` lo carga) y, si no, un texto neutro.
 */
export function agencyNameFor(
  property: PropertyDetail,
  id: string | null,
  directory: Map<string, string>,
): string {
  if (id === null) return es.properties.unknownAgency;
  const refs = [
    property.editor,
    ...property.mandates.map((mandate) => mandate.agency),
    property.closing?.closingAgency,
    property.closing?.collaborator,
  ];
  const found = refs.find((ref) => ref?.id === id && ref.name !== '');
  return found?.name ?? directory.get(id) ?? es.properties.unknownAgency;
}

/** Operación (venta o arriendo) a la que se refiere una entrada del historial, si la trae. */
export function historyOperation(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (isRecord(value) && typeof value.operation === 'string') return value.operation;
  }
  return undefined;
}
