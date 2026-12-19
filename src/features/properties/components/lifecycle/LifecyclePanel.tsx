import { useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { useLifecycleActions } from '../../hooks/useLifecycleActions';
import {
  availableLifecycleActions,
  CONFIRMATION,
  TRANSITION_PATH,
  type LifecycleAction,
} from '../../lifecycle-rules';
import { propertyErrorText } from '../../messages';
import { CloseDialog } from './CloseDialog';

const t = es.properties.lifecycle;
const labels = es.properties.detail.actions;

type ConfirmKey = 'suspend' | 'reserve' | 'cancelReservation';

/** Acciones del ciclo de vida que el servidor permite sobre este inmueble. */
export function LifecyclePanel({ property }: { property: PropertyDetail }) {
  const { transition } = useLifecycleActions(property.id);
  const [confirming, setConfirming] = useState<ConfirmKey | null>(null);
  const [closing, setClosing] = useState(false);
  const actions = availableLifecycleActions(property.allowedActions);
  if (actions.length === 0) return null;

  const run = (action: Exclude<LifecycleAction, 'close'>, done?: () => void) =>
    transition.mutate(TRANSITION_PATH[action], done ? { onSuccess: done } : undefined);
  const click = (action: LifecycleAction) => {
    transition.reset();
    if (action === 'close') setClosing(true);
    else if (CONFIRMATION[action] === 'simple') setConfirming(action as ConfirmKey);
    else run(action);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button
            key={action}
            size="sm"
            variant="outline"
            disabled={transition.isPending}
            onClick={() => click(action)}
          >
            {labels[action]}
          </Button>
        ))}
      </div>
      {!confirming && transition.isError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{propertyErrorText(transition.error)}</AlertDescription>
        </Alert>
      ) : null}
      {closing ? (
        <CloseDialog property={property} onOpenChange={(open) => setClosing(open)} />
      ) : null}
      {confirming ? (
        <ActionDialog
          key={confirming}
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(null);
          }}
          title={t.titles[confirming]}
          description={t.descriptions[confirming]}
          submitLabel={labels[confirming]}
          cancelLabel={t.cancel}
          isPending={transition.isPending}
          error={transition.error}
          errorText={propertyErrorText}
          onSubmit={() => run(confirming, () => setConfirming(null))}
        />
      ) : null}
    </div>
  );
}
