import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { propertyErrorText } from './messages';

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
