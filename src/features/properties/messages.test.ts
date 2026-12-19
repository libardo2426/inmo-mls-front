import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { UploadError } from './api/uploads-api';
import { propertyErrorText, uploadErrorText } from './messages';

const t = es.properties.errors;
const api = (status: number, code: string) => new ApiError({ status, code, title: 'x' });

describe('propertyErrorText', () => {
  it.each([
    ['403', api(403, 'forbidden'), t.forbidden],
    ['404', api(404, 'not_found'), t.notFound],
    ['red', new NetworkError(new Error('offline')), t.network],
    ['otro', new Error('boom'), t.generic],
    ['500', api(500, 'internal'), t.generic],
    ['reporte repetido', api(409, 'duplicate_open_report'), t.duplicateReport],
    ['ficha propia', api(422, 'own_property_report'), t.ownProperty],
    ['ficha propia con 403', api(403, 'own_property_report'), t.ownProperty],
    ['422', api(422, 'validation_failed'), t.validation],
  ])('%s', (_, error, expected) => {
    expect(propertyErrorText(error)).toBe(expected);
  });

  it('429 con segundos', () => {
    expect(propertyErrorText(api(429, 'rate_limited'), 12)).toBe(t.rateLimited(12));
  });
});

describe('códigos de escritura', () => {
  it.each([
    ['property_already_registered', 409, t.alreadyRegistered],
    ['exclusive_mandate_conflict', 409, t.exclusiveConflict],
    ['mandate_conflict_with_exclusive', 409, t.exclusiveConflict],
    ['mandate_already_active', 409, t.mandateActive],
    ['upload_missing', 409, t.uploadMissing],
    ['invalid_identifier', 422, t.invalidIdentifier],
    ['operation_not_enabled', 422, t.operationNotEnabled],
    ['unknown_territorial_unit', 422, t.unknownTerritory],
    ['invalid_attributes', 422, t.invalidAttributes],
    ['invalid_features', 422, t.invalidAttributes],
    ['mandate_too_short', 422, t.mandateTooShort],
    ['mandate_not_started', 422, t.mandateDates],
    ['mandate_already_expired', 422, t.mandateDates],
    ['unsupported_file_type', 422, t.unsupportedFile],
    ['file_too_large', 422, t.fileTooLarge],
    ['upload_mismatch', 422, t.uploadMismatch],
    ['not_property_editor', 403, t.notEditor],
    ['media_not_found', 404, t.mediaNotFound],
  ])('%s', (code, status, expected) => {
    expect(propertyErrorText(api(status, code))).toBe(expected);
  });
});

describe('uploadErrorText', () => {
  it('distingue la URL vencida, el fallo de subida y los demás errores', () => {
    const u = es.properties.uploads;
    expect(uploadErrorText(new UploadError('expired'))).toBe(u.expired);
    expect(uploadErrorText(new UploadError('failed'))).toBe(u.failed);
    expect(uploadErrorText(new NetworkError(new Error('x')))).toBe(t.network);
    expect(uploadErrorText(api(422, 'file_too_large'))).toBe(t.fileTooLarge);
  });
});
