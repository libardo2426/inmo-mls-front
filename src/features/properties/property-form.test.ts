import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/http';
import { registerPropertyBodySchema, type PropertyDefinitions } from '@/lib/api/schemas';
import { propertyDetailFixture } from '@/test/fixtures';
import {
  emptyPropertyForm,
  firstStepWithError,
  fieldsFromApiError,
  fromDetail,
  parseWizardSearch,
  propertyFormReducer,
  toRegisterBody,
  toUpdateBody,
  validateStep,
  type PropertyFormValues,
} from './property-form';

const LOCALE = 'es-CO';

const apartment: PropertyDefinitions = {
  propertyType: { code: 'apartment', label: 'Apartamento' },
  groups: [
    {
      code: 'general',
      label: 'General',
      fields: [
        {
          code: 'bedrooms',
          label: 'Habitaciones',
          type: 'integer',
          required: true,
          min: 0,
          max: 50,
        },
        { code: 'bathrooms', label: 'Baños', type: 'integer', required: false },
        { code: 'stratum', label: 'Estrato', type: 'text', required: false },
      ],
      features: [
        { code: 'elevator', label: 'Ascensor' },
        { code: 'security', label: 'Vigilancia' },
      ],
    },
  ],
};
const lot: PropertyDefinitions = {
  propertyType: { code: 'lot', label: 'Lote' },
  groups: [
    {
      code: 'general',
      label: 'General',
      fields: [{ code: 'bedrooms', label: 'Habitaciones', type: 'integer', required: false }],
      features: [{ code: 'elevator', label: 'Ascensor' }],
    },
  ],
};

/** Los valores equivalentes al ejemplo de `contexto-para-frontend.md` (registro). */
function guideValues(overrides: Partial<PropertyFormValues> = {}): PropertyFormValues {
  return {
    ...emptyPropertyForm(),
    propertyType: 'apartment',
    uniqueIdentifier: '50C-1557984',
    territorialUnitCode: '11001',
    address: 'Calle 1 # 2-3',
    addressVisibility: 'approximate',
    latitude: '4,711',
    longitude: '-74,0721',
    builtArea: '78,5',
    description: 'Apartamento remodelado',
    attributes: { bedrooms: 3, bathrooms: 2, stratum: '4' },
    features: ['elevator', 'security'],
    operation: 'sale',
    mandateType: 'exclusive',
    startDate: '2026-11-01',
    endDate: '2027-05-01',
    listPrice: '350.000.000',
    visitInstructions: 'Coordinar con portería',
    ...overrides,
  };
}

describe('toRegisterBody', () => {
  it('arma el cuerpo del ejemplo de la guía y pasa el esquema generado', () => {
    const body = toRegisterBody(guideValues(), LOCALE);
    expect(body).not.toBeNull();
    expect(registerPropertyBodySchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({
      listPriceMinor: '35000000000',
      location: { latitude: 4.711, longitude: -74.0721 },
      builtArea: 78.5,
      mandate: {
        operation: 'sale',
        type: 'exclusive',
        visitInstructions: 'Coordinar con portería',
      },
    });
  });

  it('omite privateTerms si está cerrado y location si no hay coordenadas', () => {
    const body = toRegisterBody(guideValues({ latitude: '', longitude: '' }), LOCALE);
    expect(body?.mandate.privateTerms).toBeUndefined();
    expect(body?.location).toBeUndefined();
  });

  it('arma los términos privados con importes en centavos y contacto', () => {
    const body = toRegisterBody(
      guideValues({
        privateTermsOpen: true,
        netPrice: '330.000.000',
        minPrice: '',
        commissionKind: 'percent',
        commissionValue: '3',
        ownerName: 'Carlos Propietario',
        ownerPhone: '+573001112233',
      }),
      LOCALE,
    );
    expect(body?.mandate.privateTerms).toEqual({
      netPriceMinor: '33000000000',
      commission: { kind: 'percent', value: '3' },
      ownerContact: { name: 'Carlos Propietario', phone: '+573001112233' },
    });
  });

  it('devuelve null si el precio de lista no es un importe válido', () => {
    expect(toRegisterBody(guideValues({ listPrice: 'abc' }), LOCALE)).toBeNull();
  });
});

describe('validateStep', () => {
  it('ubicacion marca matrícula, municipio y dirección vacíos', () => {
    const fields = validateStep('ubicacion', emptyPropertyForm(), undefined, LOCALE);
    expect(fields).toContain('uniqueIdentifier');
    expect(fields).toContain('territorialUnitCode');
    expect(fields).toContain('address');
    expect(fields).toContain('propertyType');
  });

  it('ubicacion marca coordenadas a medias o fuera de rango', () => {
    const half = validateStep('ubicacion', guideValues({ longitude: '' }), undefined, LOCALE);
    expect(half).toContain('longitude');
    const range = validateStep('ubicacion', guideValues({ latitude: '91' }), undefined, LOCALE);
    expect(range).toContain('latitude');
    expect(validateStep('ubicacion', guideValues(), undefined, LOCALE).size).toBe(0);
  });

  it('caracteristicas marca attributes.bedrooms requerido', () => {
    const fields = validateStep(
      'caracteristicas',
      guideValues({ attributes: {} }),
      apartment,
      LOCALE,
    );
    expect([...fields]).toEqual(['attributes.bedrooms']);
  });

  it('caracteristicas marca un área que no es número positivo', () => {
    const fields = validateStep(
      'caracteristicas',
      guideValues({ builtArea: '-3' }),
      apartment,
      LOCALE,
    );
    expect([...fields]).toEqual(['builtArea']);
  });

  it('encargo marca endDate anterior a startDate y listPrice inválido', () => {
    const fields = validateStep(
      'encargo',
      guideValues({ startDate: '2027-05-01', endDate: '2026-11-01', listPrice: '' }),
      undefined,
      LOCALE,
    );
    expect(fields).toContain('endDate');
    expect(fields).toContain('listPrice');
    expect(validateStep('encargo', guideValues(), undefined, LOCALE).size).toBe(0);
  });

  it('encargo exige nombre del propietario si hay teléfono o correo', () => {
    const fields = validateStep(
      'encargo',
      guideValues({ privateTermsOpen: true, ownerPhone: '300' }),
      undefined,
      LOCALE,
    );
    expect([...fields]).toEqual(['ownerName']);
  });
});

describe('propertyFormReducer', () => {
  it('changeType descarta atributos y características ajenos y los deja en lastDropped', () => {
    const state = guideValues({
      attributes: { bedrooms: 3, stratum: '4' },
      features: ['elevator', 'security'],
    });
    const next = propertyFormReducer(state, {
      type: 'changeType',
      propertyType: 'lot',
      definitions: lot,
    });
    expect(next.propertyType).toBe('lot');
    expect(next.attributes).toEqual({ bedrooms: 3 });
    expect(next.features).toEqual(['elevator']);
    expect(next.lastDropped.sort()).toEqual(['security', 'stratum']);
  });

  it('changeType con restore devuelve los atributos y características guardados y borra el aviso', () => {
    const saved = guideValues({
      attributes: { bedrooms: 3, stratum: '4' },
      features: ['security'],
    });
    const pruned = propertyFormReducer(saved, {
      type: 'changeType',
      propertyType: 'lot',
      definitions: lot,
    });
    expect(pruned.attributes).toEqual({ bedrooms: 3 });
    const back = propertyFormReducer(pruned, {
      type: 'changeType',
      propertyType: saved.propertyType,
      restore: { attributes: saved.attributes, features: saved.features },
    });
    expect(back.propertyType).toBe(saved.propertyType);
    expect(back.attributes).toEqual({ bedrooms: 3, stratum: '4' });
    expect(back.features).toEqual(['security']);
    expect(back.lastDropped).toEqual([]);
  });

  it('setAttribute con undefined quita la clave y toggleFeature alterna', () => {
    let state = propertyFormReducer(emptyPropertyForm(), {
      type: 'setAttribute',
      code: 'bedrooms',
      value: 2,
    });
    expect(state.attributes).toEqual({ bedrooms: 2 });
    state = propertyFormReducer(state, {
      type: 'setAttribute',
      code: 'bedrooms',
      value: undefined,
    });
    expect(state.attributes).toEqual({});
    state = propertyFormReducer(state, { type: 'toggleFeature', code: 'elevator' });
    expect(state.features).toEqual(['elevator']);
    state = propertyFormReducer(state, { type: 'toggleFeature', code: 'elevator' });
    expect(state.features).toEqual([]);
  });
});

describe('toUpdateBody', () => {
  const initial = fromDetail(propertyDetailFixture() as never, LOCALE);

  it('devuelve {} sin cambios', () => {
    expect(toUpdateBody(initial, { ...initial }, LOCALE)).toEqual({});
  });

  it('envía solo lo cambiado', () => {
    expect(toUpdateBody(initial, { ...initial, address: 'Carrera 5 # 6-7' }, LOCALE)).toEqual({
      address: 'Carrera 5 # 6-7',
    });
  });

  it('envía attributes completos al cambiar una clave', () => {
    const current = { ...initial, attributes: { ...initial.attributes, bedrooms: 4 } };
    expect(toUpdateBody(initial, current, LOCALE)).toEqual({
      attributes: { bedrooms: 4, parking: true },
    });
  });

  it('envía location null al vaciar las coordenadas y el área como número', () => {
    const current = { ...initial, latitude: '', longitude: '', builtArea: '90,25' };
    expect(toUpdateBody(initial, current, LOCALE)).toEqual({ location: null, builtArea: 90.25 });
  });
});

describe('fromDetail', () => {
  it('trae los campos del inmueble como texto en el locale', () => {
    const values = fromDetail(propertyDetailFixture() as never, LOCALE);
    expect(values).toMatchObject({
      uniqueIdentifier: '50C-1557984',
      territorialUnitCode: '05001',
      builtArea: '85,5',
      landArea: '',
      latitude: '6.2',
      longitude: '-75.5',
      attributes: { bedrooms: 3, parking: true },
    });
  });
});

describe('errores del servidor', () => {
  it('fieldsFromApiError lee details.issues de invalid_attributes', () => {
    const error = new ApiError({
      status: 422,
      code: 'invalid_attributes',
      title: 'x',
      details: { issues: [{ path: ['attributes', 'bedrooms'] }, { path: 'listPriceMinor' }] },
    });
    expect([...fieldsFromApiError(error)].sort()).toEqual(['attributes.bedrooms', 'listPrice']);
  });

  it('fieldsFromApiError lee errors[].path y traduce el encargo', () => {
    const error = new ApiError({
      status: 422,
      code: 'validation',
      title: 'x',
      errors: [
        { path: 'mandate.startDate', code: 'invalid', message: 'x' },
        { path: 'mandate.privateTerms.ownerContact.name', code: 'invalid', message: 'x' },
        { path: 'location.latitude', code: 'invalid', message: 'x' },
      ],
    });
    expect([...fieldsFromApiError(error)].sort()).toEqual(['latitude', 'ownerName', 'startDate']);
  });

  it('firstStepWithError devuelve el primer paso con error o null', () => {
    expect(firstStepWithError(new Set(['attributes.bedrooms', 'endDate']))).toBe('caracteristicas');
    expect(firstStepWithError(new Set(['endDate']))).toBe('encargo');
    expect(firstStepWithError(new Set())).toBeNull();
  });
});

describe('parseWizardSearch', () => {
  it('acepta los pasos conocidos y cae en ubicacion con lo demás', () => {
    expect(parseWizardSearch({ paso: 'encargo' })).toEqual({ paso: 'encargo' });
    expect(parseWizardSearch({ paso: 'otro' })).toEqual({ paso: 'ubicacion' });
    expect(parseWizardSearch({})).toEqual({ paso: 'ubicacion' });
  });
});
