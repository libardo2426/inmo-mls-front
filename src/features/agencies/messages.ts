import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';

const BY_CODE: Record<string, string> = {
  forbidden: es.agencies.errors.forbidden,
  agency_not_reviewable: es.agencies.errors.notReviewable,
  review_reason_required: es.agencies.errors.reasonRequired,
  agency_not_found: es.agencies.errors.notFound,
  agency_not_suspendable: es.agencies.errors.notSuspendable,
  agency_not_suspended: es.agencies.errors.notSuspended,
};

/** Texto en español para un error de las pantallas de agencias. Decide por `code`, nunca por el título. */
export function agencyErrorMessage(error: unknown): string {
  if (error instanceof NetworkError) return es.agencies.errors.network;
  if (error instanceof ApiError) {
    if (error.status === 429) return es.agencies.errors.rateLimited(error.retryAfterSeconds);
    const byCode = BY_CODE[error.code];
    if (byCode) return byCode;
    return error.requestId
      ? `${es.agencies.errors.generic} (${es.agencies.errors.reference}: ${error.requestId})`
      : es.agencies.errors.generic;
  }
  return es.agencies.errors.generic;
}

/** La inmobiliaria cambió de estado antes de que llegara la acción (otra persona se adelantó). */
export function isLifecycleConflict(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'agency_not_suspendable' || error.code === 'agency_not_suspended')
  );
}
