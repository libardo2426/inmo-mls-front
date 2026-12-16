import { useMutation } from '@tanstack/react-query';
import { usePropertiesApi } from './usePropertiesApi';

/** Pide la URL firmada y la abre. Es una mutación: la URL caduca, no se cachea. */
export function useDownloadDocument() {
  const api = usePropertiesApi();
  return useMutation({
    mutationFn: (id: string) => api.downloadDocument(id),
    onSuccess: ({ url, fileName }) => {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    },
  });
}
