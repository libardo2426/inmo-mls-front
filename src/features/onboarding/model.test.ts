import { describe, expect, it } from 'vitest';
import { emptyValues, toUpdateBody } from './model';

const initial = {
  ...emptyValues,
  tradeName: 'Demo',
  legalName: 'Demo S.A.S.',
  taxId: '9001234567',
  phone: '3001234567',
  officeName: 'Sede',
  municipalityCode: '05001',
  officeAddress: 'Calle 1',
};

describe('toUpdateBody', () => {
  it.each([
    ['sin cambios', {}, {}],
    ['espacios de más no son un cambio', { tradeName: ' Demo ' }, {}],
    ['borrar un opcional manda null', { phone: '' }, { phone: null }],
    [
      'solo la dirección, sin location',
      { officeAddress: 'Calle 2' },
      { mainOffice: { address: 'Calle 2' } },
    ],
    ['municipio', { municipalityCode: '11001' }, { mainOffice: { territorialUnitCode: '11001' } }],
    ['NIT', { taxId: '8001972684' }, { taxId: '8001972684' }],
  ])('%s', (_name, change, expected) => {
    expect(toUpdateBody(initial, { ...initial, ...change })).toEqual(expected);
  });
});
