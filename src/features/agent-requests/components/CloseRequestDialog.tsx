import { ActionDialog } from '@/components/shared/ActionDialog';
import type { AgentRequest } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useCloseAgentRequest } from '../hooks/useAgentRequestMutations';
import { agentRequestErrorText } from '../messages';

const t = es.agentRequests;

type Props = { request: AgentRequest; onOpenChange: (open: boolean) => void };

/** Cerrar una solicitud: es definitivo, así que pide confirmación. Se monta solo mientras está abierto. */
export function CloseRequestDialog({ request, onOpenChange }: Props) {
  const close = useCloseAgentRequest();
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.closeDialog.title}
      description={t.closeDialog.description}
      submitLabel={t.actions.close}
      cancelLabel={t.actions.cancel}
      destructive
      isPending={close.isPending}
      error={close.error}
      errorText={agentRequestErrorText}
      onSubmit={() => close.mutate(request.id, { onSuccess: () => onOpenChange(false) })}
    />
  );
}
