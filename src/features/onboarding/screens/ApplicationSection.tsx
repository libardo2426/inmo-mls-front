import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useCan, useMe } from '@/lib/permissions';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import type { AgencyApplication } from '@/lib/api/schemas';
import { ResubmitDialog } from '../components/ResubmitDialog';
import { useMyApplication } from '../hooks/useMyApplication';

const t = es.onboarding.application;
const f = es.onboarding.form;

type Props = { onResubmitted: () => void; onUnauthorized: () => void };

/** Lo enviado al MLS y, si la devolvieron, el motivo y cómo corregirla y reenviarla. */
export function ApplicationSection({ onResubmitted, onUnauthorized }: Props) {
  const agencyId = useMe().membership?.agencyId ?? null;
  const can = useCan();
  const canRead = can('agency.read') && agencyId !== null;
  const application = useMyApplication(agencyId ?? '', canRead);

  if (!canRead) return null;
  if (application.isPending) {
    return (
      <p role="status" className="type-data flex items-center gap-2">
        <Spinner /> {t.loading}
      </p>
    );
  }
  if (application.isError) {
    return (
      <div className="flex flex-col gap-3">
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t.error}</AlertDescription>
        </Alert>
        <Button type="button" variant="outline" onClick={() => void application.refetch()}>
          {es.states.retry}
        </Button>
      </div>
    );
  }
  return (
    <Loaded
      agency={application.data}
      onResubmitted={onResubmitted}
      onUnauthorized={onUnauthorized}
    />
  );
}

function Loaded({ agency, onResubmitted, onUnauthorized }: Props & { agency: AgencyApplication }) {
  const formatDate = useFormatDate();
  const location = useTerritoryName(agency.mainOffice.territorialUnitCode);
  const can = useCan();
  const canUpdate = can('agency.update');
  const canResubmit = can('agency.resubmit');
  const [confirming, setConfirming] = useState(false);
  const returned = agency.status === 'changes_requested';

  return (
    <div className="flex flex-col gap-4">
      {returned && agency.reviewReason ? (
        <Alert role="note">
          <AlertTitle>{t.reason}</AlertTitle>
          <AlertDescription className="break-words whitespace-pre-line">
            {agency.reviewReason}
          </AlertDescription>
        </Alert>
      ) : null}
      <DescriptionList>
        <DescriptionItem label={f.tradeName}>{agency.tradeName}</DescriptionItem>
        <DescriptionItem label={f.legalName}>{agency.legalName}</DescriptionItem>
        <DescriptionItem
          label={es.agencies.detail.fields.taxId}
        >{`${agency.taxIdType} ${agency.taxId}`}</DescriptionItem>
        <DescriptionItem label={f.municipality}>{location.label}</DescriptionItem>
        <DescriptionItem label={es.agencies.detail.fields.submittedAt}>
          {formatDate(agency.submittedAt)}
        </DescriptionItem>
      </DescriptionList>
      {returned && canUpdate ? (
        <Button asChild variant="outline">
          <Link to="/inmobiliaria-inactiva/corregir">{t.edit}</Link>
        </Button>
      ) : null}
      {returned && canResubmit ? (
        <Button type="button" onClick={() => setConfirming(true)}>
          {t.resubmit}
        </Button>
      ) : null}
      {confirming ? (
        <ResubmitDialog
          agencyId={agency.id}
          onClose={() => setConfirming(false)}
          onDone={onResubmitted}
          onUnauthorized={onUnauthorized}
        />
      ) : null}
    </div>
  );
}
