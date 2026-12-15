import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useFormatDate } from '@/lib/format';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import { useModeratedProperty } from '../hooks/useModeratedProperty';
import { suspensionActionFor, type SuspensionAction } from '../model';
import { SuspensionDialog } from './SuspensionDialog';

const text = es.moderation.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

function Territory({ code }: { code: string }) {
  return <>{useTerritoryName(code).label}</>;
}

/** Resumen de la ficha de un inmueble dentro de un caso de moderación. */
export function PropertySummary({ propertyId }: { propertyId: string }) {
  const query = useModeratedProperty(propertyId);
  const formatDate = useFormatDate();
  const property = query.data;
  const [dialog, setDialog] = useState<SuspensionAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (query.isPending) {
    return (
      <div role="status" aria-label={es.states.loading} className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-4 w-48" />
      </div>
    );
  }

  if (!property) {
    return query.error instanceof ApiError && query.error.code === 'property_not_found' ? (
      <EmptyState title={text.propertyUnavailable} description={propertyId} />
    ) : (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  }

  const action = suspensionActionFor(property);

  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border p-3">
      <DescriptionList>
        <DescriptionItem label={property.identifierLabel}>
          {property.uniqueIdentifier}
        </DescriptionItem>
        <DescriptionItem label={text.fields.status}>
          <StatusBadge tone={property.status === 'suspended' ? 'danger' : 'neutral'}>
            {lookup(es.properties.status, property.status)}
          </StatusBadge>
        </DescriptionItem>
        <DescriptionItem label={text.fields.type}>
          {lookup(es.properties.types, property.propertyType)}
        </DescriptionItem>
        <DescriptionItem label={text.fields.address}>{property.address ?? '—'}</DescriptionItem>
        <DescriptionItem label={text.fields.territory}>
          <Territory code={property.territorialUnitCode} />
        </DescriptionItem>
        <DescriptionItem label={text.fields.editor}>{property.editor?.name ?? '—'}</DescriptionItem>
      </DescriptionList>
      {property.mlsSuspension ? (
        <div className="bg-danger/10 flex flex-col gap-1 rounded-lg p-2 text-sm">
          <p className="font-medium">
            {text.suspendedSince(formatDate(property.mlsSuspension.since))}
          </p>
          {property.mlsSuspension.reason ? (
            <p className="break-words">{property.mlsSuspension.reason}</p>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <Alert variant="warning" role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {action ? (
        <Button
          className="self-start"
          variant={action === 'suspend' ? 'destructive' : 'outline'}
          disabled={query.isFetching}
          onClick={() => {
            setNotice(null);
            setDialog(action);
          }}
        >
          {es.moderation.suspension.actions[action]}
        </Button>
      ) : null}
      {dialog ? (
        <SuspensionDialog
          key={dialog}
          propertyId={propertyId}
          action={dialog}
          onOpenChange={(open) => (open ? undefined : setDialog(null))}
          onStale={setNotice}
        />
      ) : null}
      <Link
        to="/inmuebles/$propertyId"
        params={{ propertyId }}
        search={{}}
        className="type-data self-start underline"
      >
        {text.openProperty}
      </Link>
    </article>
  );
}
