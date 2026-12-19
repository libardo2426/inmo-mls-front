import { ActionDialog } from '@/components/shared/ActionDialog';
import type { AgentRequest } from '@/lib/api/schemas';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useAnswerAgentRequest } from '../hooks/useAgentRequestMutations';
import { agentRequestErrorText } from '../messages';

const t = es.agentRequests;

type Props = { request: AgentRequest; onOpenChange: (open: boolean) => void };

/** Responder una solicitud recibida. Se monta solo mientras está abierto. */
export function AnswerRequestDialog({ request, onOpenChange }: Props) {
  const answer = useAnswerAgentRequest();
  const formatDate = useFormatDate();
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={t.answer.title}
      description={t.answer.description}
      submitLabel={t.actions.answer}
      cancelLabel={t.actions.cancel}
      text={{ label: t.answer.field, help: t.answer.help, max: 2000 }}
      isPending={answer.isPending}
      error={answer.error}
      errorText={agentRequestErrorText}
      onSubmit={(response) =>
        answer.mutate({ id: request.id, response }, { onSuccess: () => onOpenChange(false) })
      }
    >
      <div className="bg-muted flex flex-col gap-1 rounded-lg p-3">
        <p className="type-label">{t.answer.original}</p>
        <p className="type-data font-medium">{t.kinds[request.kind]}</p>
        <p className="type-data wrap-break-word whitespace-pre-wrap">{request.message}</p>
        {request.proposedVisitAt ? (
          <p className="type-data text-text-muted">
            {t.answer.proposedVisit}: {formatDate(request.proposedVisitAt)}
          </p>
        ) : null}
      </div>
    </ActionDialog>
  );
}
