import { Link } from '@tanstack/react-router';
import { SendIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useCreateAgentRequest } from '../hooks/useAgentRequestMutations';
import { agentRequestErrorText } from '../messages';
import { toProposedVisitAt } from '../visit-date';

const t = es.agentRequests;
const R = t.request;
const SENT = { bandeja: 'enviadas' } as const;

const SentLink = () => (
  <Link to="/solicitudes" search={SENT} className="type-data underline">
    {R.viewSent}
  </Link>
);

function RequestForm({
  propertyId,
  onOpenChange,
  onDone,
}: {
  propertyId: string;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const id = useId();
  const create = useCreateAgentRequest();
  const [kind, setKind] = useState<'information' | 'visit'>('information');
  const [visitAt, setVisitAt] = useState('');
  const [pastError, setPastError] = useState(false);
  const duplicate =
    create.error instanceof ApiError && create.error.code === 'duplicate_open_request';

  const submit = (message: string) => {
    const proposed = kind === 'visit' ? toProposedVisitAt(visitAt, new Date()) : null;
    setPastError(proposed === 'past');
    if (proposed === 'past') return;
    create.mutate(
      {
        propertyId,
        kind,
        message,
        ...(proposed ? { proposedVisitAt: proposed } : {}),
      },
      { onSuccess: onDone },
    );
  };

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={R.title}
      description={R.description}
      submitLabel={R.submit}
      cancelLabel={t.actions.cancel}
      text={{ label: R.message, help: R.help, max: 2000 }}
      isPending={create.isPending}
      error={create.error}
      errorText={agentRequestErrorText}
      onSubmit={submit}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-kind`}>{R.kind}</Label>
        <NativeSelect
          id={`${id}-kind`}
          value={kind}
          onChange={(event) => {
            const next = event.target.value === 'visit' ? 'visit' : 'information';
            setKind(next);
            // La fecha solo viaja con Visita: al volver a Información se descarta.
            if (next === 'information') {
              setVisitAt('');
              setPastError(false);
            }
          }}
        >
          <option value="information">{t.kinds.information}</option>
          <option value="visit">{t.kinds.visit}</option>
        </NativeSelect>
      </div>
      {kind === 'visit' ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-visit`}>{R.visitAt}</Label>
          <Input
            id={`${id}-visit`}
            type="datetime-local"
            value={visitAt}
            aria-invalid={pastError || undefined}
            aria-describedby={pastError ? `${id}-visit-error` : undefined}
            onChange={(event) => {
              setVisitAt(event.target.value);
              setPastError(false);
            }}
          />
          {pastError ? (
            <p id={`${id}-visit-error`} role="alert" className="text-destructive text-sm">
              {R.pastVisit}
            </p>
          ) : null}
        </div>
      ) : null}
      {duplicate ? <SentLink /> : null}
    </ActionDialog>
  );
}

/** Botón «Solicitar información o visita» con su diálogo. Quien lo pinta decide si corresponde. */
export function RequestPropertyDialog({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="outline"
        onClick={() => {
          setDone(false);
          setOpen(true);
        }}
      >
        <SendIcon aria-hidden="true" />
        {R.open}
      </Button>
      {done ? (
        <p role="status" className="type-data flex flex-wrap gap-2">
          {R.done} <SentLink />
        </p>
      ) : null}
      {open ? (
        <RequestForm
          propertyId={propertyId}
          onOpenChange={setOpen}
          onDone={() => {
            setOpen(false);
            setDone(true);
          }}
        />
      ) : null}
    </div>
  );
}
