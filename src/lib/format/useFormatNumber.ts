import { useContext, useMemo } from 'react';
import { MeContext } from '@/lib/permissions/context';

/** Formato de números con el locale del país de la sesión (`me.config.locale`). */
export function useFormatNumber(): (value: number) => string {
  const locale = useContext(MeContext)?.config.locale;
  return useMemo(() => {
    const format = new Intl.NumberFormat(locale);
    return (value: number) => format.format(value);
  }, [locale]);
}
