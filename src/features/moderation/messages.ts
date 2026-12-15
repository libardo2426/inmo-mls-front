import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';

const text = es.moderation.errors;

const BY_CODE: Record<string, string> = {
  forbidden: text.forbidden,
  report_already_closed: text.alreadyDecided,
  duplicate_already_decided: text.alreadyDecided,
  report_not_found: text.reportNotFound,
  duplicate_not_found: text.duplicateNotFound,
  invalid_moderation_note: text.invalidNote,
  property_not_found: text.propertyNotFound,
  property_mls_suspended: text.alreadySuspended,
  invalid_status_transition: text.invalidTransition,
};

/** Texto en español para un error de moderación. Decide por `code`, nunca por el título. */
export function moderationErrorMessage(error: unknown): string {
  if (error instanceof NetworkError) return text.network;
  if (error instanceof ApiError) {
    if (error.status === 429) return text.rateLimited(error.retryAfterSeconds);
    const byCode = BY_CODE[error.code];
    if (byCode) return byCode;
    return error.requestId
      ? `${text.generic} (${text.reference}: ${error.requestId})`
      : text.generic;
  }
  return text.generic;
}

/** Otra persona decidió el caso antes (409). */
export function isAlreadyDecided(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'report_already_closed' || error.code === 'duplicate_already_decided')
  );
}
