import { createFileRoute } from '@tanstack/react-router';
import {
  parseEditSearch,
  toEditSearchInput,
  type EditSearchInput,
} from '@/features/properties/edit-model';
import { EditPropertyScreen } from '@/features/properties/screens/EditPropertyScreen';
import { assertCan } from '@/lib/permissions';

// El `_` final de `$propertyId_` saca esta ruta del layout de la ficha: es otra pantalla.
export const Route = createFileRoute('/_protegido/inmuebles/$propertyId_/editar')({
  validateSearch: (search: Record<string, unknown>): EditSearchInput =>
    toEditSearchInput(parseEditSearch(search)),
  // Lo que se puede editar lo decide `allowedActions` del servidor, dentro de la pantalla.
  beforeLoad: ({ context }) => assertCan(context.me, 'property.read', 'network'),
  component: EditPropertyRoute,
});

function EditPropertyRoute() {
  const { propertyId } = Route.useParams();
  // Se normaliza otra vez: el router conserva claves que `validateSearch` descarta.
  const search = parseEditSearch(Route.useSearch());
  return <EditPropertyScreen propertyId={propertyId} search={search} />;
}
