import { ActionDialog } from '@/components/shared/ActionDialog';
import type { AgencyApplication } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useLifecycleAgency } from '../hooks/useLifecycleAgency';
import { agencyErrorMessage, isLifecycleConflict } from '../messages';
import { REASON_MAX, type LifecycleAction } from '../review-rules';

type Props = {
  action: LifecycleAction;
  agency: AgencyApplication;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (action: LifecycleAction) => void;
  /** La inmobiliaria ya había cambiado de estado (409). */
  onConflict?: () => void;
};

/** Suspender pide motivo y escribir el nombre comercial; reactivar es una confirmación simple. */
export function LifecycleDialog({ action, agency, open, onOpenChange, onDone, onConflict }: Props) {
  const text = es.agencies.lifecycle;
  const review = es.agencies.review;
  const mutation = useLifecycleAgency();
  const suspending = action === 'suspend';

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={text.titles[action]}
      description={text.descriptions[action]}
      submitLabel={text.actions[action]}
      cancelLabel={review.cancel}
      destructive={suspending}
      notice={review.twoFactorNotice}
      text={
        suspending
          ? { label: review.reasonLabel, help: review.reasonHelp(REASON_MAX), max: REASON_MAX }
          : undefined
      }
      confirmName={
        suspending
          ? { label: review.confirmNameLabel(agency.tradeName), expected: agency.tradeName }
          : undefined
      }
      isPending={mutation.isPending}
      error={mutation.error}
      errorText={(error, waiting) => {
        if (isLifecycleConflict(error)) return null;
        return waiting > 0 ? es.agencies.errors.rateLimited(waiting) : agencyErrorMessage(error);
      }}
      onSubmit={(reason) =>
        mutation.mutate(
          { id: agency.id, action, ...(suspending ? { reason } : {}) },
          {
            onSuccess: () => onDone(action),
            onError: (error) => {
              if (isLifecycleConflict(error)) {
                onOpenChange(false);
                onConflict?.();
              }
            },
          },
        )
      }
    />
  );
}
