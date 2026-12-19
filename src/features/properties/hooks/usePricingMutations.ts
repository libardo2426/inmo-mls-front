import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { OfferedCommissionBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import type { Operation } from '../api/properties-api';
import { usePropertiesApi } from './usePropertiesApi';

/** Precio de lista y comisión ofrecida de un inmueble, por operación. */
export function usePricingMutations(id: string) {
  const api = usePropertiesApi();
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: propertyKeys.all });
  const setListPrice = useMutation({
    mutationFn: (input: { operation: Operation; amountMinor: string }) =>
      api.setListPrice(id, input.operation, input.amountMinor),
    onSuccess,
  });
  const setOfferedCommission = useMutation({
    mutationFn: (input: { operation: Operation; body: OfferedCommissionBody }) =>
      api.setOfferedCommission(id, input.operation, input.body),
    onSuccess,
  });
  return { setListPrice, setOfferedCommission };
}
