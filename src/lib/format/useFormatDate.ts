import { useCallback, useContext } from 'react';
import { MeContext } from '@/lib/permissions/context';
import { formatDate } from './date';

/**
 * `formatDate` con el locale y la zona horaria del país de la sesión (`me.config`). Fuera de
 * una sesión (p. ej. aceptar una invitación) usa los valores del navegador.
 */
export function useFormatDate(): (iso: string) => string {
  const config = useContext(MeContext)?.config;
  const locale = config?.locale;
  const timeZone = config?.timezone;
  return useCallback(
    (iso: string) =>
      formatDate(iso, { ...(locale ? { locale } : {}), ...(timeZone ? { timeZone } : {}) }),
    [locale, timeZone],
  );
}
