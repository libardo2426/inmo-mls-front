import { createFileRoute } from '@tanstack/react-router';
import { RequestPropertyDialog } from '@/features/agent-requests/components/RequestPropertyDialog';
import { canRequestProperty } from '@/features/agent-requests/request-rules';
import { parseDetailSearch, type DetailSearch } from '@/features/properties/model';
import { PropertyDetailScreen } from '@/features/properties/screens/PropertyDetailScreen';
import { assertCan, useMe } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/inmuebles/$propertyId')({
  validateSearch: (search: Record<string, unknown>): DetailSearch => parseDetailSearch(search),
  beforeLoad: ({ context }) => assertCan(context.me, 'property.read', 'network'),
  component: PropertyDetailRoute,
});

function PropertyDetailRoute() {
  const { propertyId } = Route.useParams();
  // Se normaliza otra vez: el router conserva claves que `validateSearch` descarta.
  const search = parseDetailSearch(Route.useSearch());
  const me = useMe();
  return (
    <PropertyDetailScreen
      propertyId={propertyId}
      search={search}
      renderActions={(property) =>
        canRequestProperty(me, property) ? (
          <RequestPropertyDialog key={property.id} propertyId={property.id} />
        ) : null
      }
    />
  );
}
