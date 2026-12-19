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

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;
const isWebUrl = (url: string) => /^https?:\/\//i.test(url);

function Territory({ code }: { code: string }) {
  return <>{useTerritoryName(code).label}</>;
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
    </div>
  );
}
