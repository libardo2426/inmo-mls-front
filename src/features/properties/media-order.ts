/** Mueve `id` a la posición `index` (limitada al rango); devuelve una lista nueva. */
export function moveTo(ids: readonly string[], id: string, index: number): string[] {
  const from = ids.indexOf(id);
  if (from === -1) return [...ids];
  const rest = ids.filter((other) => other !== id);
  const target = Math.max(0, Math.min(index, rest.length));
  return [...rest.slice(0, target), id, ...rest.slice(target)];
}

export const moveToStart = (ids: readonly string[], id: string) => moveTo(ids, id, 0);
export const moveToEnd = (ids: readonly string[], id: string) => moveTo(ids, id, ids.length - 1);
