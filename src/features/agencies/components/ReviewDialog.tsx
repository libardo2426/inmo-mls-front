import { ActionDialog } from '@/components/shared/ActionDialog';
import type { AgencyApplication } from '@/lib/api/schemas';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useReviewAgency } from '../hooks/useReviewAgency';
import { agencyErrorMessage } from '../messages';
import { REASON_MAX, type ReviewAction } from '../review-rules';

type Props = {
  action: ReviewAction;
  agency: AgencyApplication;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (action: ReviewAction) => void;
  /** Otra persona ya revisó la solicitud (409 `agency_not_reviewable`). */
  onConflict?: () => void;
};

const isConflict = (error: unknown) =>
  error instanceof ApiError && error.code === 'agency_not_reviewable';

/** Confirmación de una acción de revisión; rechazar exige además escribir el nombre comercial. */
export function ReviewDialog({ action, agency, open, onOpenChange, onDone, onConflict }: Props) {
  const text = es.agencies.review;
  const mutation = useReviewAgency();
  const needsReason = action !== 'approve';

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={text.titles[action]}
      description={text.descriptions[action]}
      submitLabel={text.actions[action]}
      cancelLabel={text.cancel}
      destructive={action === 'reject'}
      notice={text.twoFactorNotice}
      text={
        needsReason
          ? { label: text.reasonLabel, help: text.reasonHelp(REASON_MAX), max: REASON_MAX }
          : undefined
      }
      confirmName={
        action === 'reject'
          ? { label: text.confirmNameLabel(agency.tradeName), expected: agency.tradeName }
          : undefined
      }
      isPending={mutation.isPending}
      error={mutation.error}
      errorText={(error, waiting) => {
        if (isConflict(error)) return null;
        return waiting > 0 ? es.agencies.errors.rateLimited(waiting) : agencyErrorMessage(error);
      }}
      onSubmit={(reason) =>
        mutation.mutate(
          { id: agency.id, action, ...(needsReason ? { reason } : {}) },
          {
            onSuccess: () => onDone(action),
            onError: (error) => {
              if (isConflict(error)) {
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
