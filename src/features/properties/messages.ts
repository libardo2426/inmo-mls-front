import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';

const t = es.properties.errors;

/** Mensaje en español para un error de la API de inmuebles. Decide por estado y `code`, nunca por `title`. */
export function propertyErrorText(error: unknown, waitingSeconds = 0): string {
  if (error instanceof NetworkError) return t.network;
  if (!(error instanceof ApiError)) return t.generic;
  if (error.code === 'duplicate_open_report') return t.duplicateReport;
  if (error.code === 'own_property_report') return t.ownProperty;
  switch (error.status) {
    case 422:
      return t.validation;
    case 403:
      return t.forbidden;
    case 404:
      return t.notFound;
    case 429:
      return t.rateLimited(waitingSeconds);
    default:
      return t.generic;
  }
}
