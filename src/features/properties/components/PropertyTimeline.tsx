import { EmptyState } from '@/components/shared/EmptyState';
import { Section } from '@/components/shared/Section';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useCan, useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../api/property-detail-schema';
import { agencyNameFor, formatHistoryValue, historyOperation } from '../history';
import { useAgencyDirectory } from '../hooks/useAgencyDirectory';

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

/** Historial de la ficha como línea de tiempo, de lo más reciente a lo más antiguo. */
export function PropertyTimeline({ property }: { property: PropertyDetail }) {
  const formatDate = useFormatDate();
  const { locale } = useMe().config;
  const can = useCan();
  const directory = useAgencyDirectory({ enabled: can('agency.list') });
  const entries = [...property.history].sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  const currencyFor = (operation: unknown) =>
    (property.listPrices.find((p) => p.operation === operation) ?? property.listPrices[0])?.price
      .currency ?? property.closing?.price.currency;
  const value = (field: string, raw: unknown) =>
    // La editora viaja como id de inmobiliaria.
    field === 'editor' && typeof raw === 'string'
      ? agencyNameFor(property, raw, directory.byId)
      : formatHistoryValue(field, raw, locale, currencyFor);
  const label = (field: string, operation: string | undefined) =>
    operation
      ? `${lookup(t.history.fields, field)} · ${lookup(t.operations, operation)}`
      : lookup(t.history.fields, field);

  return (
    <Section title={t.sections.history}>
      {entries.length === 0 ? (
        <EmptyState title={t.history.empty} />
      ) : (
        <ol aria-label={t.history.caption} className="border-border flex flex-col border-l">
          {entries.map((entry, index) => (
            <li
              key={`${entry.changedAt}-${entry.field}-${String(index)}`}
              className="relative flex flex-col gap-0.5 pb-5 pl-5 last:pb-0"
            >
              <span
                aria-hidden="true"
                className="bg-primary absolute top-1.5 -left-[5px] size-2.5 rounded-full"
              />
              <time dateTime={entry.changedAt} className="type-label">
                {formatDate(entry.changedAt)}
              </time>
              <span className="type-data font-medium">
                {label(entry.field, historyOperation(entry.newValue, entry.oldValue))}
              </span>
              <span className="type-data wrap-break-word">
                {`${value(entry.field, entry.oldValue)} → ${value(entry.field, entry.newValue)}`}
              </span>
              <span className="type-data text-text-muted">
                {agencyNameFor(property, entry.agencyId, directory.byId)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
