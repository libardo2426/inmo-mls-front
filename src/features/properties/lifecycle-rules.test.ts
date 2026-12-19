import { describe, expect, it } from 'vitest';
import { propertyDetailFixture } from '@/test/fixtures';
import {
  availableLifecycleActions,
  canExtend,
  CONFIRMATION,
  isLaterDate,
  LIFECYCLE_ORDER,
  type LifecycleAction,
  type Mandate,
} from './lifecycle-rules';

type Allowed = Parameters<typeof availableLifecycleActions>[0];
const base = propertyDetailFixture().allowedActions as Allowed;
const none = { sale: false, lease: false };
const all = { sale: true, lease: false };
const allowed = (over: Partial<Record<LifecycleAction, { sale: boolean; lease: boolean }>>) =>
  ({
    ...base,
    publish: none,
    suspend: none,
    resume: none,
    reserve: none,
    cancelReservation: none,
    close: none,
    ...over,
  }) as Allowed;

describe('availableLifecycleActions', () => {
  it('sin permisos no devuelve nada', () => {
    expect(availableLifecycleActions(allowed({}))).toEqual([]);
  });
  it('con todo permitido respeta el orden', () => {
    const every = Object.fromEntries(LIFECYCLE_ORDER.map((a) => [a, all]));
    expect(availableLifecycleActions(allowed(every))).toEqual([
      'publish',
      'resume',
      'reserve',
      'cancelReservation',
      'suspend',
      'close',
    ]);
  });
  it('lee solo la operación de venta: lease sin sale no cuenta', () => {
    expect(
      availableLifecycleActions(allowed({ publish: { sale: false, lease: true } })),
    ).not.toContain('publish');
  });
});

describe('CONFIRMATION', () => {
  it('cerrar es fuerte; pausar, reservar y anular son simples; el resto, ninguna', () => {
    expect(CONFIRMATION).toEqual({
      publish: 'none',
      resume: 'none',
      reserve: 'simple',
      cancelReservation: 'simple',
      suspend: 'simple',
      close: 'strong',
    });
  });
});

describe('canExtend', () => {
  const m = propertyDetailFixture().mandates[0] as unknown as Mandate;
  it('exige encargo vigente y propio', () => {
    expect(canExtend({ ...m, active: true, mine: false })).toBe(false);
    expect(canExtend({ ...m, active: false, mine: true })).toBe(false);
    expect(canExtend({ ...m, active: true, mine: true })).toBe(true);
  });
});

describe('isLaterDate', () => {
  it('compara fechas ISO', () => {
    expect(isLaterDate('2027-04-01', '2027-04-01')).toBe(false);
    expect(isLaterDate('2027-03-31', '2027-04-01')).toBe(false);
    expect(isLaterDate('2027-04-02', '2027-04-01')).toBe(true);
  });
});
