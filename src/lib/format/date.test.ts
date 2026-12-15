import { describe, expect, it } from 'vitest';
import { formatDate } from './date';

const iso = '2026-03-04T03:00:00Z';

describe('formatDate', () => {
  it('respeta el locale', () => {
    expect(formatDate(iso, { locale: 'es-CO', timeZone: 'UTC' })).toBe('04/03/2026');
    expect(formatDate(iso, { locale: 'en-US', timeZone: 'UTC' })).toBe('03/04/2026');
  });

  it('respeta la zona horaria', () => {
    expect(formatDate(iso, { locale: 'es-CO', timeZone: 'America/Bogota' })).toBe('03/03/2026');
  });

  it('no lanza con un locale o una zona inválidos', () => {
    expect(() => formatDate(iso, { locale: 'es_CO', timeZone: 'Nada/Nada' })).not.toThrow();
    expect(formatDate(iso, { locale: 'es_CO', timeZone: 'Nada/Nada' })).toMatch(/2026/);
  });
});

describe('formatDate sin locale ni zona (pantallas sin sesión)', () => {
  it('usa los valores del navegador sin lanzar', () => {
    expect(() => formatDate(iso, {})).not.toThrow();
    expect(formatDate(iso, {})).toMatch(/2026/);
  });
});
