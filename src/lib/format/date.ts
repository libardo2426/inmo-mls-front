/** Sin `locale` o `timeZone` se usan los del navegador (pantallas sin sesión). */
export type DateFormatOptions = { locale?: string; timeZone?: string };

const formatters = new Map<string, Intl.DateTimeFormat>();

function build(locale: string | undefined, timeZone: string | undefined): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  });
}

function formatterFor({ locale, timeZone }: DateFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${timeZone ?? ''}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    // Un locale o una zona inválidos no deben tumbar la pantalla: se cae al locale del
    // navegador y a UTC.
    try {
      formatter = build(locale, timeZone);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      try {
        formatter = build(undefined, timeZone);
      } catch {
        try {
          formatter = build(locale, 'UTC');
        } catch {
          formatter = build(undefined, 'UTC');
        }
      }
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Fecha corta (día, mes y año) de un ISO 8601, con el locale y la zona del país. */
export function formatDate(iso: string, options: DateFormatOptions): string {
  return formatterFor(options).format(new Date(iso));
}
