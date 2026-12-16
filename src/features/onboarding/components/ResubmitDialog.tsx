import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { applicationKey } from '../hooks/useMyApplication';
import { useOnboardingApi } from '../hooks/useOnboardingApi';
import { applicationError } from '../messages';

const t = es.onboarding.application;

type Props = {
  agencyId: string;
  onClose: () => void;
  onDone: () => void;
  onUnauthorized: () => void;
};

export function ResubmitDialog({ agencyId, onClose, onDone, onUnauthorized }: Props) {
  const api = useOnboardingApi();
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const resubmit = useMutation({
    mutationFn: () => api.resubmit(agencyId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: applicationKey(agencyId) });
      onClose();
      onDone();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) onUnauthorized();
    },
    onSettled: () => {
      submitting.current = false;
    },
  });

  return (
    <ActionDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t.resubmitTitle}
      description={t.resubmitDescription}
      submitLabel={t.resubmit}
      cancelLabel={t.cancel}
      isPending={resubmit.isPending}
      error={resubmit.error}
      errorText={(error) => applicationError(error).message}
      onSubmit={() => {
        if (submitting.current) return;
        submitting.current = true;
        resubmit.mutate();
      }}
    />
  );
}
