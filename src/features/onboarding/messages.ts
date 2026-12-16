import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import type { AgencyFormField } from './model';

const t = es.onboarding.errors;

const BY_CODE: Record<string, { field?: AgencyFormField; message: string }> = {
  tax_id_in_use: { field: 'taxId', message: t.tax_id_in_use },
  invalid_tax_id: { field: 'taxId', message: t.invalid_tax_id },
  unknown_territorial_unit: { field: 'municipalityCode', message: t.unknown_territorial_unit },
  invalid_agency_attributes: { message: t.invalid_agency_attributes },
  agency_not_editable: { message: t.agency_not_editable },
  agency_not_reviewable: { message: t.agency_not_reviewable },
  already_member: { message: t.already_member },
  agency_not_found: { message: t.agency_not_found },
};

/** Texto en español de un error del backend y, si aplica, el campo al que pertenece. */
export function applicationError(error: unknown): { field?: AgencyFormField; message: string } {
  if (error instanceof NetworkError) return { message: es.auth.errors.network };
  if (error instanceof ApiError) {
    if (error.status === 429)
      return { message: es.auth.errors.rateLimited(error.retryAfterSeconds) };
    const known = BY_CODE[error.code];
    if (known) return known;
    if (error.status === 403) return { message: t.forbidden };
  }
  return { message: es.auth.errors.generic };
}
