import { describe, expect, it } from 'vitest';
import type { PropertyDefinitions } from '@/lib/api/schemas';
import {
  attributesSchema,
  definitionFeatureCodes,
  definitionFields,
  pruneAttributes,
  pruneFeatures,
} from './definitions-zod';

const defs: PropertyDefinitions = {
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
        { code: 'area_note', label: 'Nota', type: 'text', required: false, maxLength: 10 },
        {
          code: 'view',
          label: 'Vista',
          type: 'enum',
          required: false,
          options: [
            { code: 'city', label: 'Ciudad' },
            { code: 'park', label: 'Parque' },
          ],
        },
        { code: 'parking', label: 'Parqueadero', type: 'boolean', required: false },
        { code: 'built', label: 'Construido', type: 'date', required: false },
        { code: 'ratio', label: 'Relación', type: 'number', required: false, min: 0, max: 1 },
      ],
      features: [{ code: 'balcony', label: 'Balcón' }],
    },
    {
      code: 'extra',
      label: 'Extra',
      fields: [],
      features: [{ code: 'elevator', label: 'Ascensor' }],
    },
  ],
};

const issuePaths = (value: unknown) => {
  const result = attributesSchema(defs).safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('attributesSchema', () => {
  it('exige los campos requeridos', () => {
    expect(issuePaths({})).toEqual(['bedrooms']);
  });

  it('rechaza enteros con decimales y fuera de rango', () => {
    expect(issuePaths({ bedrooms: 3.5 })).toEqual(['bedrooms']);
    expect(issuePaths({ bedrooms: 51 })).toEqual(['bedrooms']);
    expect(issuePaths({ bedrooms: -1 })).toEqual(['bedrooms']);
  });

  it('rechaza opciones que no existen, textos largos y fechas mal formadas', () => {
    expect(issuePaths({ bedrooms: 2, view: 'sea' })).toEqual(['view']);
    expect(issuePaths({ bedrooms: 2, area_note: 'x'.repeat(11) })).toEqual(['area_note']);
    expect(issuePaths({ bedrooms: 2, built: '12/05/2020' })).toEqual(['built']);
    expect(issuePaths({ bedrooms: 2, ratio: 1.5 })).toEqual(['ratio']);
  });

  it('rechaza claves que el tipo no define', () => {
    expect(issuePaths({ bedrooms: 2, pool: true })).toEqual(['']);
  });

  it('acepta un objeto válido completo', () => {
    expect(
      issuePaths({
        bedrooms: 2,
        area_note: 'ok',
        view: 'city',
        parking: true,
        built: '2020-05-12',
        ratio: 0.5,
      }),
    ).toEqual([]);
  });
});

describe('definiciones', () => {
  it('lista los campos y las características de todos los grupos en orden', () => {
    expect(definitionFields(defs).map((f) => f.code)).toEqual([
      'bedrooms',
      'area_note',
      'view',
      'parking',
      'built',
      'ratio',
    ]);
    expect([...definitionFeatureCodes(defs)]).toEqual(['balcony', 'elevator']);
  });

  it('pruneAttributes descarta claves ajenas al tipo', () => {
    expect(pruneAttributes({ bedrooms: 2, pool: true }, defs)).toEqual({
      kept: { bedrooms: 2 },
      dropped: ['pool'],
    });
  });

  it('pruneFeatures descarta códigos ajenos', () => {
    expect(pruneFeatures(['balcony', 'jacuzzi'], defs)).toEqual({
      kept: ['balcony'],
      dropped: ['jacuzzi'],
    });
  });
});
