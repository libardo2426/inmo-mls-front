import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useFormatNumber } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../api/property-detail-schema';
import { formatMinorAmount } from '../format-money';
import { PropertyStatusBadge } from './PropertyStatusBadge';

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

type Commission = PropertyDetail['offeredCommissions'][number]['commission'];

/** Acciones que ya se hacen en la ficha o en la edición: no salen como «próximamente». */
const HANDLED_ACTIONS = new Set([
  'update',
  'manageMedia',
  'manageDocuments',
  'setListPrice',
  'setOfferedCommission',
  'publish',
  'suspend',
  'resume',
  'reserve',
  'cancelReservation',
  'close',
  'linkMandate',
]);

function actionLabels(actions: PropertyDetail['allowedActions']): string[] {
  const names = t.actions as unknown as Record<string, string>;
  return Object.entries(actions).flatMap(([key, value]) => {
    if (HANDLED_ACTIONS.has(key)) return [];
    const name = names[key] ?? key;
    if (typeof value === 'boolean') return value ? [name] : [];
    return Object.entries(value)
      .filter(([, allowed]) => allowed)
      .map(([operation]) => `${name} (${lookup(t.operations, operation)})`);
  });
}

type Props = {
  property: PropertyDetail;
  /** Acciones que sí están disponibles en esta fase (p. ej. Reportar). */
  actions?: ReactNode;
};

/** Lo que se mira siempre: estado, precio, comisión, editora y acciones. */
export function PropertySummaryPanel({ property, actions }: Props) {
  const { locale } = useMe().config;
  const formatNumber = useFormatNumber();
  const commission = (value: Commission) =>
    value.kind === 'percentage'
      ? `${formatNumber(value.basisPoints / 100)} %`
      : formatMinorAmount(value.amountMinor, value.currency, locale);
  const pending = actionLabels(property.allowedActions);

  return (
    <section
      aria-label={t.sections.summary}
      className="flex min-w-0 flex-col gap-4 rounded-xl border p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-section-title">
          {lookup(es.properties.types, property.propertyType)}
        </span>
        <PropertyStatusBadge status={property.status} />
      </div>
      {property.listPrices.length > 0 ? (
        <dl className="flex flex-col gap-1">
          {property.listPrices.map((price) => (
            <div key={price.operation}>
              <dt className="type-label">{lookup(t.operations, price.operation)}</dt>
              <dd className="type-page-title wrap-break-word">
                {formatMinorAmount(price.price.amountMinor, price.price.currency, locale)}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="type-data text-text-muted">{t.prices.empty}</p>
      )}
      {property.offeredCommissions.length > 0 ? (
        <div>
          <h3 className="type-label">{t.summary.commission}</h3>
          <dl className="flex flex-col gap-0.5">
            {property.offeredCommissions.map((offer) => (
              <div key={offer.operation} className="flex gap-2">
                <dt className="type-data text-text-muted">
                  {lookup(t.operations, offer.operation)}
                </dt>
                <dd className="type-data font-medium">{commission(offer.commission)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {property.editor ? (
        <div>
          <h3 className="type-label">{t.summary.editor}</h3>
          <p className="type-data">{property.editor.name}</p>
        </div>
      ) : null}
      {actions}
      {pending.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {pending.map((label) => (
              <Button key={label} variant="outline" size="sm" disabled>
                {label}
              </Button>
            ))}
          </div>
          <p className="type-data text-text-muted">{t.actions.soon}</p>
        </div>
      ) : null}
    </section>
  );
}
