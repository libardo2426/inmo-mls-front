import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RegisterPropertyBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Alta de un inmueble con su primer encargo (`POST /v1/properties`). */
export function useRegisterProperty() {
  const api = usePropertiesApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterPropertyBody) => api.register(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: propertyKeys.all }),
  });
}
