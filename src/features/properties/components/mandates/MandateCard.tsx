import { useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { Button } from '@/components/ui/button';
import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { useMandateMutations } from '../../hooks/useMandateMutations';
import { canExtend, type Mandate } from '../../lifecycle-rules';
import { propertyErrorText } from '../../messages';
import { ExtendMandateDialog } from './ExtendMandateDialog';
import { PrivateTermsDialog } from './PrivateTermsDialog';
import { PrivateTermsView } from './PrivateTermsView';

const t = es.properties.detail;
const mt = es.properties.mandates;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

/** Un encargo: agencia, operación, tipo, vigencia, estado, notas y condiciones privadas si llegan. */
export function MandateCard({ property, mandate }: { property: PropertyDetail; mandate: Mandate }) {
  const { locale } = useMe().config;
  const formatDate = useFormatDate();
  const { terminate } = useMandateMutations(property.id);
  const [dialog, setDialog] = useState<'extend' | 'terminate' | 'terms' | null>(null);
  const extendable = canExtend(mandate);
  const terminable = mandate.allowedActions.terminate;
  const editableTerms = mandate.allowedActions.updatePrivateTerms;
  const name = mandate.agency.name;
  const close = () => setDialog(null);
  const termsLabel = mandate.privateTerms ? mt.privateTerms.edit : mt.privateTerms.add;
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border p-4">
      <h3 className="type-data font-medium wrap-break-word">
        {mandate.agency.name} · {lookup(t.operations, mandate.operation)}
      </h3>
      <DescriptionList>
        <DescriptionItem label={t.mandates.columns.type}>
          {lookup(t.mandates.types, mandate.type)}
        </DescriptionItem>
        <DescriptionItem label={t.mandates.columns.period}>
          {`${formatDate(mandate.startDate)} – ${formatDate(mandate.endDate)}`}
        </DescriptionItem>
        <DescriptionItem label={t.mandates.columns.status}>
          {lookup(t.mandates.status, mandate.status)}
        </DescriptionItem>
        {mandate.visitInstructions ? (
          <DescriptionItem label={t.notes.visitInstructions}>
            {mandate.visitInstructions}
          </DescriptionItem>
        ) : null}
        {mandate.memberNotes ? (
          <DescriptionItem label={t.notes.memberNotes}>{mandate.memberNotes}</DescriptionItem>
        ) : null}
      </DescriptionList>
      {mandate.privateTerms ? (
        <PrivateTermsView terms={mandate.privateTerms} locale={locale} />
      ) : null}
      {extendable || terminable || editableTerms ? (
        <div className="flex flex-wrap gap-2">
          {extendable ? (
            <Button
              size="sm"
              variant="outline"
              aria-label={`${mt.extend.action} encargo de ${name}`}
              onClick={() => setDialog('extend')}
            >
              {mt.extend.action}
            </Button>
          ) : null}
          {editableTerms ? (
            <Button
              size="sm"
              variant="outline"
              aria-label={`${termsLabel} de ${name}`}
              onClick={() => setDialog('terms')}
            >
              {termsLabel}
            </Button>
          ) : null}
          {terminable ? (
            <Button
              size="sm"
              variant="outline"
              aria-label={`${mt.terminate.action} encargo de ${name}`}
              onClick={() => {
                terminate.reset();
                setDialog('terminate');
              }}
            >
              {mt.terminate.action}
            </Button>
          ) : null}
        </div>
      ) : null}
      {dialog === 'extend' ? (
        <ExtendMandateDialog
          propertyId={property.id}
          mandate={mandate}
          onOpenChange={(o) => !o && close()}
        />
      ) : null}
      {dialog === 'terms' ? (
        <PrivateTermsDialog
          propertyId={property.id}
          mandate={mandate}
          onOpenChange={(open) => !open && close()}
        />
      ) : null}
      {dialog === 'terminate' ? (
        <ActionDialog
          open
          onOpenChange={(o) => !o && close()}
          title={mt.terminate.title}
          description={mt.terminate.description}
          submitLabel={mt.terminate.submit}
          cancelLabel={mt.cancel}
          destructive
          isPending={terminate.isPending}
          error={terminate.error}
          errorText={propertyErrorText}
          onSubmit={() => terminate.mutate(mandate.id, { onSuccess: close })}
        />
      ) : null}
    </article>
  );
}
