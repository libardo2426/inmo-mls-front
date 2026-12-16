import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useOnboardingApi } from './useOnboardingApi';

export const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 300;

/** Municipios cuyo nombre contiene `input`. La clave lleva el texto: una respuesta vieja no pisa a la nueva. */
export function useMunicipalitySearch(input: string) {
  const api = useOnboardingApi();
  const text = input.trim();
  const [q, setQ] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setQ(text), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useQuery({
    queryKey: ['onboarding', 'municipalities', q],
    queryFn: ({ signal }) => api.searchMunicipalities(q, signal),
    enabled: q.length >= MIN_QUERY_LENGTH,
    staleTime: Infinity,
    retry: false,
  });
  return { ...query, tooShort: text.length < MIN_QUERY_LENGTH, settling: text !== q };
}
