import { ApiError, NetworkError } from '@/lib/http';
import { UploadError } from './api/uploads-api';
import { es } from '@/lib/i18n/es';

const t = es.properties.errors;

const CODE_TEXTS: Record<string, string> = {
  property_already_registered: t.alreadyRegistered,
  exclusive_mandate_conflict: t.exclusiveConflict,
  mandate_conflict_with_exclusive: t.exclusiveConflict,
  mandate_already_active: t.mandateActive,
  upload_missing: t.uploadMissing,
  invalid_identifier: t.invalidIdentifier,
  operation_not_enabled: t.operationNotEnabled,
  unknown_territorial_unit: t.unknownTerritory,
  invalid_attributes: t.invalidAttributes,
  invalid_features: t.invalidAttributes,
  mandate_too_short: t.mandateTooShort,
  mandate_not_started: t.mandateDates,
  mandate_already_expired: t.mandateDates,
  unsupported_file_type: t.unsupportedFile,
  file_too_large: t.fileTooLarge,
  upload_mismatch: t.uploadMismatch,
  not_property_editor: t.notEditor,
  media_not_found: t.mediaNotFound,
};

/** Mensaje en español para un error de la API de inmuebles. Decide por estado y `code`, nunca por `title`. */
export function propertyErrorText(error: unknown, waitingSeconds = 0): string {
  if (error instanceof NetworkError) return t.network;
  if (!(error instanceof ApiError)) return t.generic;
  if (error.code === 'duplicate_open_report') return t.duplicateReport;
  if (error.code === 'own_property_report') return t.ownProperty;
  const byCode = CODE_TEXTS[error.code];
  if (byCode) return byCode;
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

/** Mensaje para un fallo de subida: la URL prefirmada o la API de medios y documentos. */
export function uploadErrorText(error: unknown, waitingSeconds = 0): string {
  if (error instanceof UploadError) {
    return error.kind === 'expired' ? es.properties.uploads.expired : es.properties.uploads.failed;
  }
  return propertyErrorText(error, waitingSeconds);
}
