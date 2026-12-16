/** El backend guarda los importes en centavos: 2 decimales fijos (no los de `Intl`, que en COP son 0). */
export const MINOR_UNIT_DECIMALS = 2;

/** `amountMinor` (texto de dígitos en unidades menores) con símbolo de moneda, en el locale de la sesión. */
export function formatMinorAmount(amountMinor: string, currency: string, locale: string): string {
  if (!/^\d+$/.test(amountMinor)) return amountMinor;
  const scale = 10n ** BigInt(MINOR_UNIT_DECIMALS);
  const value = BigInt(amountMinor);
  const cents = (value % scale).toString().padStart(MINOR_UNIT_DECIMALS, '0');
  // Se formatea la parte entera (BigInt, sin perder precisión) y se sustituyen los decimales.
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: MINOR_UNIT_DECIMALS,
    maximumFractionDigits: MINOR_UNIT_DECIMALS,
  })
    .formatToParts(value / scale)
    .map((part) => (part.type === 'fraction' ? cents : part.value))
    .join('');
}
