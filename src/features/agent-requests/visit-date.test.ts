import { describe, expect, it } from 'vitest';
import { toProposedVisitAt } from './visit-date';

const NOW = new Date('2026-12-19T12:00:00');

describe('toProposedVisitAt', () => {
  it('vacío no envía fecha', () => {
    expect(toProposedVisitAt('', NOW)).toBeNull();
    expect(toProposedVisitAt('   ', NOW)).toBeNull();
  });
  it('una fecha pasada o igual a ahora se rechaza', () => {
    expect(toProposedVisitAt('2026-12-19T11:59', NOW)).toBe('past');
    expect(toProposedVisitAt('2026-12-19T12:00', NOW)).toBe('past');
  });
  it('un texto que no es fecha se rechaza', () => {
    expect(toProposedVisitAt('mañana', NOW)).toBe('past');
  });
  it('una fecha futura da un ISO con zona del mismo instante', () => {
    const iso = toProposedVisitAt('2027-03-10T15:30', NOW);
    expect(iso).toMatch(/Z$/);
    expect(Date.parse(iso as string)).toBe(new Date('2027-03-10T15:30').getTime());
  });
});
