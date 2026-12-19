import { Link } from '@tanstack/react-router';
import { ImageOffIcon } from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import type { PropertyListItem } from '@/lib/api/schemas';
import { useFormatNumber } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import { formatMinorAmount } from '../format-money';
import { PropertyStatusBadge } from './PropertyStatusBadge';

const t = es.properties.search;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

function Cover({ url }: { url: string | null }) {
  // Las URL de las fotos van firmadas y caducan: si fallan, se muestra el marcador.
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) {
    return (
      <div className="bg-muted text-muted-foreground flex aspect-[4/3] flex-col items-center justify-center gap-1 text-xs">
        <ImageOffIcon aria-hidden="true" className="size-6" />
        <span>{t.noPhoto}</span>
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      className="aspect-[4/3] w-full object-cover"
      onError={() => setFailed(url)}
    />
  );
}

/** Un inmueble del listado. Toda la tarjeta es el enlace a la ficha. */
export function PropertyCard({
  property,
  search,
  highlighted = false,
  onHighlight,
}: {
  property: PropertyListItem;
  search: Record<string, unknown>;
  /** Resaltada porque su marcador del mapa está activo. */
  highlighted?: boolean;
  onHighlight?: (id: string | null) => void;
}) {
  const { locale, areaUnit } = useMe().config;
  const formatNumber = useFormatNumber();
  const territory = useTerritoryName(property.territorialUnitCode);
  const area = property.builtArea ?? property.landArea;

  return (
    <Link
      to="/inmuebles/$propertyId"
      params={{ propertyId: property.id }}
      search={search}
      id={`property-card-${property.id}`}
      data-highlighted={highlighted}
      className="focus-visible:ring-ring data-[highlighted=true]:ring-primary rounded-xl outline-none focus-visible:ring-2 data-[highlighted=true]:ring-2"
      onFocus={() => onHighlight?.(property.id)}
      onBlur={() => onHighlight?.(null)}
      onMouseEnter={() => onHighlight?.(property.id)}
      onMouseLeave={() => onHighlight?.(null)}
    >
      <Card className="hover:border-primary h-full gap-3 overflow-hidden pt-0 pb-4 transition-colors">
        <Cover url={property.coverPhotoUrl} />
        <CardContent className="flex flex-col gap-1 px-4">
          {property.prices.map((price) => (
            <p key={price.operation} className="type-section-title">
              <span>{formatMinorAmount(price.amountMinor, price.currency, locale)}</span>
              <span className="type-label ml-2">
                {lookup(es.properties.detail.operations, price.operation)}
              </span>
            </p>
          ))}
          <p className="type-data font-medium">
            {lookup(es.properties.types, property.propertyType)}
          </p>
          <p className="type-data text-text-muted">{territory.label}</p>
          {property.address ? (
            <p className="type-data text-text-muted">{property.address}</p>
          ) : null}
          <p className="type-data flex flex-wrap gap-x-3">
            {property.bedrooms !== null ? (
              <span>{t.bedrooms(formatNumber(property.bedrooms))}</span>
            ) : null}
            {property.bathrooms !== null ? (
              <span>{t.bathrooms(formatNumber(property.bathrooms))}</span>
            ) : null}
            {area !== null ? (
              <span>{`${formatNumber(area)} ${lookup(es.properties.areaUnits, areaUnit)}`}</span>
            ) : null}
          </p>
          <div className="flex items-center justify-between gap-2 pt-1">
            <PropertyStatusBadge status={property.status} />
            <span className="type-label">{property.uniqueIdentifier}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
