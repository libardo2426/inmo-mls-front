import { ActionDialog } from '@/components/shared/ActionDialog';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useMlsSuspension } from '../hooks/useMlsSuspension';
import { moderationErrorMessage } from '../messages';
import type { SuspensionAction } from '../model';

const REASON_MAX = 500;

/** La ficha cambió de estado antes de que llegara la acción. */
const isStale = (error: unknown) => error instanceof ApiError && error.status === 409;

type Props = {
  propertyId: string;
  action: SuspensionAction;
  onOpenChange: (open: boolean) => void;
  onStale: (message: string) => void;
};

/** Suspender una ficha pide motivo; levantar la suspensión es una confirmación simple. */
export function SuspensionDialog({ propertyId, action, onOpenChange, onStale }: Props) {
  const text = es.moderation.suspension;
  const mutation = useMlsSuspension();
  const suspending = action === 'suspend';

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={text.titles[action]}
      description={text.descriptions[action]}
      submitLabel={text.actions[action]}
      cancelLabel={text.cancel}
      destructive={suspending}
      text={
        suspending
          ? { label: text.reasonLabel, help: text.reasonHelp(REASON_MAX), max: REASON_MAX }
          : undefined
      }
      isPending={mutation.isPending}
      error={mutation.error}
      errorText={(error, waiting) => {
        if (isStale(error)) return null;
        return waiting > 0
          ? es.moderation.errors.rateLimited(waiting)
          : moderationErrorMessage(error);
      }}
      onSubmit={(reason) =>
        mutation.mutate(
          { propertyId, action, ...(suspending ? { reason } : {}) },
          {
            onSuccess: () => onOpenChange(false),
            onError: (error) => {
              if (!isStale(error)) return;
              onOpenChange(false);
              onStale(moderationErrorMessage(error));
            },
          },
        )
      }
    />
  );
}
