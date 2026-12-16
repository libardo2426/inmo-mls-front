import { describe, expect, it } from 'vitest';
import { formatMinorAmount, MINOR_UNIT_DECIMALS } from './format-money';

describe('formatMinorAmount', () => {
  it('usa 2 decimales fijos (centavos), no los de Intl', () => {
    expect(MINOR_UNIT_DECIMALS).toBe(2);
    expect(formatMinorAmount('35000000000', 'COP', 'es-CO')).toContain('350.000.000,00');
  });

  it('usa los separadores del locale recibido', () => {
    expect(formatMinorAmount('35000000050', 'COP', 'es-CO')).toContain('350.000.000,50');
    expect(formatMinorAmount('35000000050', 'COP', 'en-US')).toContain('350,000,000.50');
  });

  it('formatea importes menores a una unidad', () => {
    expect(formatMinorAmount('5', 'COP', 'es-CO')).toContain('0,05');
  });

  it('no pierde precisión con 18 dígitos', () => {
    expect(formatMinorAmount('999999999999999999', 'COP', 'es-CO')).toContain(
      '9.999.999.999.999.999,99',
    );
  });

  it('con una entrada no numérica devuelve el texto original', () => {
    expect(formatMinorAmount('abc', 'COP', 'es-CO')).toBe('abc');
  });
});
