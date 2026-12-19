/**
 * Valor de un `datetime-local` → `proposedVisitAt` ISO con zona. Vacío → `null` (no se envía);
 * pasado o ilegible → `'past'` (bloquea el envío).
 */
export function toProposedVisitAt(local: string, now: Date): string | null | 'past' {
  if (local.trim() === '') return null;
  const at = new Date(local);
  if (Number.isNaN(at.getTime()) || at.getTime() <= now.getTime()) return 'past';
  return at.toISOString();
}
