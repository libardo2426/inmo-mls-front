import { useCallback } from 'react';
import { useMe } from '@/lib/permissions/context';
import { formatDate } from './date';

/** `formatDate` con el locale y la zona horaria del país de la sesión (`me.config`). */
export function useFormatDate(): (iso: string) => string {
  const { locale, timezone } = useMe().config;
  return useCallback(
    (iso: string) => formatDate(iso, { locale, timeZone: timezone }),
    [locale, timezone],
  );
}
