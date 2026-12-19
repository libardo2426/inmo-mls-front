import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LinkMandateBody, PrivateTermsBody } from '@/lib/api/schemas';
import { propertyKeys } from '../api/keys';
import { usePropertiesApi } from './usePropertiesApi';

/** Encargos de un inmueble: vincular, prorrogar, terminar y editar condiciones privadas. */
export function useMandateMutations(propertyId: string) {
  const api = usePropertiesApi();
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: propertyKeys.all });
  const link = useMutation({
    mutationFn: (body: LinkMandateBody) => api.linkMandate(propertyId, body),
    onSuccess,
  });
  const extend = useMutation({
    mutationFn: (input: { mandateId: string; endDate: string }) =>
      api.extendMandate(input.mandateId, input.endDate),
    onSuccess,
  });
  const terminate = useMutation({
    mutationFn: (mandateId: string) => api.terminateMandate(mandateId),
    onSuccess,
  });
  const updatePrivateTerms = useMutation({
    mutationFn: (input: { mandateId: string; body: PrivateTermsBody }) =>
      api.updatePrivateTerms(input.mandateId, input.body),
    onSuccess,
  });
  return { link, extend, terminate, updatePrivateTerms };
}
