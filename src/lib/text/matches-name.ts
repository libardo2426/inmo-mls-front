const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();

/** ¿Coincide lo escrito con el nombre? Sin distinguir mayúsculas ni acentos, recortando espacios. */
export function matchesName(typed: string, expected: string): boolean {
  const normalized = normalize(typed);
  return normalized !== '' && normalized === normalize(expected);
}
