import { DataTable, type Column } from '@/components/shared/DataTable';
import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { Section } from '@/components/shared/Section';
import { useFormatDate, useFormatNumber } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import type { PropertyDetail } from '../api/property-detail-schema';
import { formatMinorAmount } from '../format-money';
import { usePropertyDefinitions } from '../hooks/usePropertyDefinitions';
import { variantUrl } from '../media';
import { SignedImage } from './PropertyGallery';

type Mandate = PropertyDetail['mandates'][number];
type Terms = NonNullable<Mandate['privateTerms']>;

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;
const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

function Territory({ code }: { code: string }) {
  return <>{useTerritoryName(code).label}</>;
}

function PrivateTerms({ terms, locale }: { terms: Terms; locale: string }) {
  const money = (value: { amountMinor: string; currency: string }) =>
    formatMinorAmount(value.amountMinor, value.currency, locale);
  const commission = ({ kind, value }: NonNullable<Terms['commission']>) =>
    kind === 'percent'
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(Number(value))} %`
      : new Intl.NumberFormat(locale, {
          style: 'currency',
          currency: terms.currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        }).format(Number(value));
  const contact = terms.ownerContact;
  return (
    <div className="flex flex-col gap-1">
      <h4 className="type-label">{t.notes.privateTerms}</h4>
      <DescriptionList>
        {terms.netPrice ? (
          <DescriptionItem label={t.notes.netPrice}>{money(terms.netPrice)}</DescriptionItem>
        ) : null}
        {terms.minPrice ? (
          <DescriptionItem label={t.notes.minPrice}>{money(terms.minPrice)}</DescriptionItem>
        ) : null}
        {terms.commission ? (
          <DescriptionItem label={t.notes.commission}>
            {commission(terms.commission)}
          </DescriptionItem>
        ) : null}
        {contact ? (
          <DescriptionItem label={t.notes.ownerContact}>
            {[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')}
          </DescriptionItem>
        ) : null}
      </DescriptionList>
    </div>
  );
}

/** Pestaña Detalles: todo lo descriptivo de la ficha. Cada dato ausente simplemente no se pinta. */
export function PropertyDetailsTab({ property }: { property: PropertyDetail }) {
  const { locale } = useMe().config;
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  const definitions = usePropertyDefinitions(property.propertyType);
  const groups = definitions.data?.groups ?? [];
  const fields = new Map(groups.flatMap((g) => g.fields.map((field) => [field.code, field])));
  const featureLabels = new Map(groups.flatMap((g) => g.features.map((f) => [f.code, f.label])));

  const attributeValue = (code: string, value: string | number | boolean) => {
    if (typeof value === 'boolean') return value ? t.yes : t.no;
    const option = fields.get(code)?.options?.find((o) => o.code === value);
    if (option) return option.label;
    return typeof value === 'number' ? formatNumber(value) : value;
  };
  const area = (value: number) =>
    `${formatNumber(value)} ${lookup(es.properties.areaUnits, property.areaUnit)}`;
  const coordinate = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const attributes = Object.entries(property.attributes);
  const { floorPlans, links } = property.media;
  const webLinks = links.filter((link) => isWebUrl(link.url));

  const columns: Column<Mandate>[] = [
    { id: 'agency', header: t.mandates.columns.agency, cell: (m) => m.agency.name },
    {
      id: 'op',
      header: t.mandates.columns.operation,
      cell: (m) => lookup(t.operations, m.operation),
    },
    { id: 'type', header: t.mandates.columns.type, cell: (m) => lookup(t.mandates.types, m.type) },
    {
      id: 'period',
      header: t.mandates.columns.period,
      cell: (m) => `${formatDate(m.startDate)} – ${formatDate(m.endDate)}`,
    },
    {
      id: 'status',
      header: t.mandates.columns.status,
      cell: (m) => lookup(t.mandates.status, m.status),
    },
  ];
  const withNotes = property.mandates.filter(
    (m) => m.visitInstructions || m.memberNotes || m.privateTerms,
  );

  return (
    <div className="flex flex-col gap-4">
      {property.mlsSuspension ? (
        <Section title={t.sections.suspension}>
          <DescriptionList>
            <DescriptionItem label={t.suspension.since}>
              {formatDate(property.mlsSuspension.since)}
            </DescriptionItem>
            {property.mlsSuspension.reason ? (
              <DescriptionItem label={t.suspension.reason}>
                {property.mlsSuspension.reason}
              </DescriptionItem>
            ) : null}
          </DescriptionList>
        </Section>
      ) : null}
      {property.closing ? (
        <Section title={t.sections.closing}>
          <DescriptionList>
            <DescriptionItem label={t.closing.operation}>
              {lookup(t.operations, property.closing.operation)}
            </DescriptionItem>
            <DescriptionItem label={t.closing.price}>
              {formatMinorAmount(
                property.closing.price.amountMinor,
                property.closing.price.currency,
                locale,
              )}
            </DescriptionItem>
            <DescriptionItem label={t.closing.closedOn}>
              {formatDate(property.closing.closedOn)}
            </DescriptionItem>
            {property.closing.closingAgency ? (
              <DescriptionItem label={t.closing.closingAgency}>
                {property.closing.closingAgency.name}
              </DescriptionItem>
            ) : null}
            {property.closing.collaborator ? (
              <DescriptionItem label={t.closing.collaborator}>
                {property.closing.collaborator.name}
              </DescriptionItem>
            ) : null}
          </DescriptionList>
        </Section>
      ) : null}
      <Section title={t.sections.data}>
        <DescriptionList>
          <DescriptionItem label={t.fields.identifier}>
            {property.identifierLabel} ({lookup(t.identifierStatus, property.identifierStatus)})
          </DescriptionItem>
          <DescriptionItem label={t.fields.type}>
            {definitions.data?.propertyType.label ??
              lookup(es.properties.types, property.propertyType)}
          </DescriptionItem>
          <DescriptionItem label={t.fields.location}>
            <Territory code={property.territorialUnitCode} />
          </DescriptionItem>
          {property.address ? (
            <DescriptionItem label={t.fields.address}>{property.address}</DescriptionItem>
          ) : null}
          {property.addressVisibility !== 'exact' ? (
            <DescriptionItem label={t.fields.addressVisibility}>
              {lookup(t.addressVisibility, property.addressVisibility)}
            </DescriptionItem>
          ) : null}
          {property.location ? (
            <DescriptionItem label={t.fields.coordinates}>
              {`${coordinate.format(property.location.latitude)}; ${coordinate.format(property.location.longitude)}`}
            </DescriptionItem>
          ) : null}
          {property.builtArea !== null ? (
            <DescriptionItem label={t.fields.builtArea}>{area(property.builtArea)}</DescriptionItem>
          ) : null}
          {property.landArea !== null ? (
            <DescriptionItem label={t.fields.landArea}>{area(property.landArea)}</DescriptionItem>
          ) : null}
          {property.description ? (
            <DescriptionItem label={t.fields.description}>{property.description}</DescriptionItem>
          ) : null}
          {property.features.length > 0 ? (
            <DescriptionItem label={t.fields.features}>
              {property.features.map((code) => featureLabels.get(code) ?? code).join(', ')}
            </DescriptionItem>
          ) : null}
          {attributes.map(([code, value]) => (
            <DescriptionItem key={code} label={fields.get(code)?.label ?? code}>
              {attributeValue(code, value)}
            </DescriptionItem>
          ))}
        </DescriptionList>
      </Section>
      {floorPlans.length > 0 ? (
        <Section title={t.floorPlans}>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[...floorPlans]
              .sort((a, b) => a.position - b.position)
              .map((plan, index) => (
                <li key={plan.id}>
                  <SignedImage
                    url={variantUrl(plan, 'max')}
                    alt={t.gallery.floorPlan(index + 1)}
                    className="aspect-[4/3] w-full rounded-lg"
                  />
                </li>
              ))}
          </ul>
        </Section>
      ) : null}
      {webLinks.length > 0 ? (
        <Section title={t.links.title}>
          <ul className="flex flex-col gap-1">
            {webLinks.map((link) => (
              <li key={`${link.kind}-${link.url}`}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="type-data underline"
                >
                  {link.kind === 'video' ? t.links.video : t.links.virtual_tour}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section title={t.sections.mandates}>
        <DataTable
          columns={columns}
          rows={property.mandates}
          getRowKey={(m) => m.id}
          caption={t.mandates.caption}
          empty={{ title: t.mandates.empty }}
        />
        {withNotes.map((mandate) => (
          <div key={mandate.id} className="mt-3 flex flex-col gap-2 rounded-lg border p-3">
            <h3 className="type-data font-medium">
              {mandate.agency.name} · {lookup(t.operations, mandate.operation)}
            </h3>
            {mandate.visitInstructions || mandate.memberNotes ? (
              <DescriptionList>
                {mandate.visitInstructions ? (
                  <DescriptionItem label={t.notes.visitInstructions}>
                    {mandate.visitInstructions}
                  </DescriptionItem>
                ) : null}
                {mandate.memberNotes ? (
                  <DescriptionItem label={t.notes.memberNotes}>
                    {mandate.memberNotes}
                  </DescriptionItem>
                ) : null}
              </DescriptionList>
            ) : null}
            {mandate.privateTerms ? (
              <PrivateTerms terms={mandate.privateTerms} locale={locale} />
            ) : null}
          </div>
        ))}
      </Section>
    </div>
  );
}
