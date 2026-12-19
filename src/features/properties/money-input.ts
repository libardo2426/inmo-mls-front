import { MINOR_UNIT_DECIMALS } from './format-money';

const MAX_MINOR_DIGITS = 18;

export function separators(locale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.5);
  return {
    group: parts.find((p) => p.type === 'group')?.value ?? '',
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
  };
}

/** Texto con los separadores del locale → texto con `.` decimal y sin miles; no usa `number`. */
export function normalizeDecimal(text: string, locale: string): string {
  const { group, decimal } = separators(locale);
  let value = text.trim();
  if (group) value = value.split(group).join('');
  return value.split(decimal).join('.');
}

/**
 * Importe escrito por la persona (en el formato de su locale) → `amountMinor`.
 * `null` si está vacío, es cero, negativo, trae más de 2 decimales o no cabe en 18 dígitos.
 */
export function parseAmountInput(text: string, locale: string): string | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalizeDecimal(text, locale));
  if (!match) return null;
  const minor = ((match[1] ?? '') + (match[2] ?? '').padEnd(MINOR_UNIT_DECIMALS, '0')).replace(
    /^0+(?=\d)/,
    '',
  );
  if (minor === '0' || minor.length > MAX_MINOR_DIGITS) return null;
  return minor;
}

/** `amountMinor` → texto editable en el locale, sin símbolo de moneda. */
export function amountMinorToInput(amountMinor: string, locale: string): string {
  if (!/^\d+$/.test(amountMinor)) return amountMinor;
  const scale = 10n ** BigInt(MINOR_UNIT_DECIMALS);
  const value = BigInt(amountMinor);
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value / scale);
  const cents = (value % scale).toString().padStart(MINOR_UNIT_DECIMALS, '0');
  return cents === '00' ? whole : `${whole}${separators(locale).decimal}${cents}`;
}

/** Porcentaje escrito → texto que cumple `^\d{1,3}(\.\d{1,2})?$` y es ≤ 100; `null` si no. */
export function parsePercentInput(text: string, locale: string): string | null {
  const value = normalizeDecimal(text, locale);
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null;
  return Number(value) > 100 ? null : value;
}
