import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../../api/property-detail-schema';
import type { Mandate } from '../../lifecycle-rules';
import { PrivateTermsView } from './PrivateTermsView';

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

/** Un encargo: agencia, operación, tipo, vigencia, estado, notas y condiciones privadas si llegan. */
export function MandateCard({ mandate }: { property: PropertyDetail; mandate: Mandate }) {
  const { locale } = useMe().config;
  const formatDate = useFormatDate();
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
    </article>
  );
}
