import { useMutation } from '@tanstack/react-query';
import { usePropertiesApi } from './usePropertiesApi';

function openWithLink(url: string, fileName: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.click();
}

/**
 * Pide la URL firmada y la abre. Es una mutación: la URL caduca, no se cachea. La pestaña se abre
 * antes de la petición, dentro del clic: Safari bloquea las que se abren después de un `await`.
 */
export function useDownloadDocument() {
  const api = usePropertiesApi();
  const mutation = useMutation({
    mutationFn: async ({ id, tab }: { id: string; tab: Window | null }) => {
      try {
        const { url, fileName } = await api.downloadDocument(id);
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          openWithLink(url, fileName);
        }
      } catch (error) {
        tab?.close();
        throw error;
      }
    },
  });
  return {
    isPending: mutation.isPending,
    download: (id: string, options: { onError: (error: unknown) => void }) =>
      mutation.mutate({ id, tab: window.open('', '_blank') }, options),
  };
}
