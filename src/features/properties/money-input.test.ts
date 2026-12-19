import { describe, expect, it } from 'vitest';
import { amountMinorToInput, parseAmountInput, parsePercentInput } from './money-input';

describe('parseAmountInput', () => {
  it('lee separadores de miles y decimales de es-CO sin perder precisión', () => {
    expect(parseAmountInput('350.000.000,50', 'es-CO')).toBe('35000000050');
    expect(parseAmountInput('350000000', 'es-CO')).toBe('35000000000');
    expect(parseAmountInput('1,5', 'es-CO')).toBe('150');
  });

  it('lee el formato de otro locale', () => {
    expect(parseAmountInput('1,234.5', 'en-US')).toBe('123450');
  });

  it('rechaza más de 2 decimales, negativos, vacío, cero y más de 18 dígitos', () => {
    expect(parseAmountInput('12,345', 'es-CO')).toBe(null);
    expect(parseAmountInput('-5', 'es-CO')).toBe(null);
    expect(parseAmountInput('', 'es-CO')).toBe(null);
    expect(parseAmountInput('0', 'es-CO')).toBe(null);
    expect(parseAmountInput('abc', 'es-CO')).toBe(null);
    expect(parseAmountInput('9'.repeat(17), 'es-CO')).toBe(null);
    expect(parseAmountInput('9'.repeat(16), 'es-CO')).toBe('9'.repeat(16) + '00');
  });
});

describe('amountMinorToInput', () => {
  it('formatea con los separadores del locale y sin símbolo de moneda', () => {
    expect(amountMinorToInput('35000000050', 'es-CO')).toBe('350.000.000,50');
    expect(amountMinorToInput('35000000000', 'es-CO')).toBe('350.000.000');
    expect(amountMinorToInput('5', 'es-CO')).toBe('0,05');
  });

  it('ida y vuelta conserva el valor', () => {
    expect(parseAmountInput(amountMinorToInput('35000000050', 'es-CO'), 'es-CO')).toBe(
      '35000000050',
    );
  });
});

describe('parsePercentInput', () => {
  it('lee porcentajes con la coma del locale', () => {
    expect(parsePercentInput('3,5', 'es-CO')).toBe('3.5');
    expect(parsePercentInput('3', 'es-CO')).toBe('3');
    expect(parsePercentInput('100', 'es-CO')).toBe('100');
  });

  it('rechaza mayores a 100, con más de 2 decimales, negativos y vacíos', () => {
    expect(parsePercentInput('101', 'es-CO')).toBe(null);
    expect(parsePercentInput('3,555', 'es-CO')).toBe(null);
    expect(parsePercentInput('-1', 'es-CO')).toBe(null);
    expect(parsePercentInput('', 'es-CO')).toBe(null);
  });
});

describe('separador de miles mal puesto (es-CO)', () => {
  it('un punto que no agrupa de a 3 dígitos no se borra: el importe se rechaza', () => {
    expect(parseAmountInput('350000000.50', 'es-CO')).toBeNull();
    expect(parseAmountInput('1500.5', 'es-CO')).toBeNull();
    expect(parseAmountInput('1.500', 'es-CO')).toBe('150000');
    expect(parseAmountInput('1.500.000,25', 'es-CO')).toBe('150000025');
  });

  it('porcentaje y comisión no aceptan separador de miles: «3.5» se rechaza, no vale 35', () => {
    expect(parsePercentInput('3.5', 'es-CO')).toBeNull();
    expect(parsePercentInput('3,5', 'es-CO')).toBe('3.5');
  });
});
