import { describe, expect, it } from 'vitest';
import type { PropertyDetail } from './api/property-detail-schema';
import { es } from '@/lib/i18n/es';
import { propertyDetailFixture } from '@/test/fixtures';
import { agencyNameFor, formatHistoryValue } from './history';

describe('formatHistoryValue', () => {
  it('list_price con importe usa el formato de dinero', () => {
    expect(
      formatHistoryValue('list_price', { amountMinor: '35000000000', currency: 'COP' }, 'es-CO'),
    ).toContain('350.000.000,00');
  });

  it('status traduce un código conocido y deja crudo uno desconocido', () => {
    expect(formatHistoryValue('status', 'active', 'es-CO')).toBe('Activo');
    expect(formatHistoryValue('status', 'raro', 'es-CO')).toBe('raro');
  });

  it('el importe usa el locale recibido', () => {
    expect(
      formatHistoryValue('list_price', { amountMinor: '35000000050', currency: 'COP' }, 'en-US'),
    ).toContain('350,000,000.50');
  });

  it('editor con nombre muestra el nombre', () => {
    expect(formatHistoryValue('editor', { id: 'x', name: 'Ana Pérez' }, 'es-CO')).toBe('Ana Pérez');
  });

  it.each([null, undefined])('un valor %s se muestra como sin dato', (value) => {
    expect(formatHistoryValue('status', value, 'es-CO')).toBe('—');
  });

  it('un objeto no reconocido nunca es [object Object]', () => {
    const text = formatHistoryValue('editor', { foo: 1 }, 'es-CO');
    expect(text).not.toContain('[object Object]');
    expect(text).toBe('—');
  });

  it('un número o booleano se muestra como texto', () => {
    expect(formatHistoryValue('status', 7, 'es-CO')).toBe('7');
    expect(formatHistoryValue('status', true, 'es-CO')).toBe('true');
  });
});

describe('formas reales del backend', () => {
  it('status llega como { status }', () => {
    expect(formatHistoryValue('status', { status: 'active' }, 'es-CO')).toBe('Activo');
  });

  it('offered_commission en porcentaje se muestra como «3 %»', () => {
    expect(
      formatHistoryValue(
        'offered_commission',
        { operation: 'sale', kind: 'percentage', basisPoints: 300, percentage: '3' },
        'es-CO',
      ),
    ).toBe('3 %');
  });

  it('offered_commission fija se muestra como importe', () => {
    expect(
      formatHistoryValue(
        'offered_commission',
        { operation: 'lease', kind: 'fixed', amountMinor: '150000000', currency: 'COP' },
        'es-CO',
      ),
    ).toContain('1.500.000,00');
  });
});

describe('agencyNameFor', () => {
  const ref = (id: string, name: string) => ({ id, name });
  const property = propertyDetailFixture({
    editor: ref('editor', 'La editora'),
    mandates: [{ ...propertyDetailFixture().mandates[0], agency: ref('mandato', 'Del encargo') }],
    closing: {
      operation: 'sale',
      price: { amountMinor: '1', currency: 'COP' },
      closedOn: '2026-11-20',
      closingAgency: ref('cierre', 'Del cierre'),
      collaborator: ref('colabora', 'Colaboradora'),
    },
  }) as unknown as PropertyDetail;
  const directory = new Map([
    ['editor', 'Nombre del directorio'],
    ['otra', 'Solo en directorio'],
  ]);

  it.each([
    ['editor', 'La editora'],
    ['mandato', 'Del encargo'],
    ['cierre', 'Del cierre'],
    ['colabora', 'Colaboradora'],
    ['otra', 'Solo en directorio'],
    ['nadie', es.properties.unknownAgency],
    [null, es.properties.unknownAgency],
  ])('%s → %s', (id, name) => {
    expect(agencyNameFor(property, id, directory)).toBe(name);
  });
});
