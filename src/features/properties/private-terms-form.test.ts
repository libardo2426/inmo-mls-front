import { describe, expect, it } from 'vitest';
import { es } from '@/lib/i18n/es';
import { bodyFromDraft, draftFromTerms, type PrivateTermsDraft } from './private-terms-form';

const LOCALE = 'es-CO';
const empty = draftFromTerms(undefined, LOCALE);
const e = es.properties.form.errors;

describe('draftFromTerms', () => {
  it('sin condiciones da un borrador vacío', () => {
    expect(empty).toEqual({
      netPrice: '',
      minPrice: '',
      commissionKind: 'percent',
      commissionValue: '',
      ownerName: '',
      ownerPhone: '',
      ownerEmail: '',
    });
  });

  it('formatea importes y comisión con el locale', () => {
    const draft = draftFromTerms(
      {
        currency: 'COP',
        netPrice: { amountMinor: '150000050', currency: 'COP' },
        minPrice: null,
        commission: { kind: 'amount', value: '1500000.5' },
        ownerContact: { name: 'Dueña', phone: '300', email: null },
      } as never,
      LOCALE,
    );
    expect(draft).toMatchObject({
      netPrice: '1.500.000,50',
      commissionKind: 'amount',
      commissionValue: '1500000,5',
      ownerName: 'Dueña',
      ownerPhone: '300',
      ownerEmail: '',
    });
  });
});

describe('bodyFromDraft', () => {
  it('todo vacío envía null en cada campo', () => {
    expect(bodyFromDraft(empty, LOCALE)).toEqual({
      ok: true,
      body: { netPriceMinor: null, minPriceMinor: null, commission: null, ownerContact: null },
    });
  });

  it('convierte el precio neto escrito en es-CO', () => {
    const result = bodyFromDraft({ ...empty, netPrice: '1.500.000,50' }, LOCALE);
    expect(result).toMatchObject({ ok: true, body: { netPriceMinor: '150000050' } });
  });

  it('un precio inválido da error en su campo', () => {
    expect(bodyFromDraft({ ...empty, minPrice: 'abc' }, LOCALE)).toEqual({
      ok: false,
      errors: { minPrice: e.minPrice },
    });
  });

  it('comisión en porcentaje y en valor fijo', () => {
    expect(
      bodyFromDraft({ ...empty, commissionKind: 'percent', commissionValue: '2,5' }, LOCALE),
    ).toMatchObject({ body: { commission: { kind: 'percent', value: '2.5' } } });
    expect(
      bodyFromDraft({ ...empty, commissionKind: 'amount', commissionValue: '1500,25' }, LOCALE),
    ).toMatchObject({ body: { commission: { kind: 'amount', value: '1500.25' } } });
    expect(bodyFromDraft({ ...empty, commissionValue: '150' }, LOCALE)).toMatchObject({
      ok: false,
      errors: { commissionValue: e.commissionValue },
    });
  });

  it('teléfono o correo sin nombre dan error en el nombre', () => {
    const draft: PrivateTermsDraft = { ...empty, ownerPhone: '3001234567' };
    expect(bodyFromDraft(draft, LOCALE)).toEqual({
      ok: false,
      errors: { ownerName: e.ownerName },
    });
  });

  it('con nombre arma el contacto y omite lo vacío', () => {
    expect(
      bodyFromDraft({ ...empty, ownerName: ' Dueña ', ownerEmail: 'a@b.co' }, LOCALE),
    ).toMatchObject({ body: { ownerContact: { name: 'Dueña', email: 'a@b.co' } } });
  });

  it('un correo inválido da error en el correo', () => {
    expect(bodyFromDraft({ ...empty, ownerName: 'D', ownerEmail: 'no-es-correo' }, LOCALE)).toEqual(
      {
        ok: false,
        errors: { ownerEmail: e.ownerEmail },
      },
    );
  });
});
