import { createFileRoute, redirect } from '@tanstack/react-router';
import { parsePropertyFilters, type PropertyFilters } from '@/features/properties/model';
import { MyPropertiesScreen } from '@/features/properties/screens/MyPropertiesScreen';
import { assertCan } from '@/lib/permissions';

/** La inmobiliaria sale de la sesión: un `agency` en la URL se descarta. */
function parseSearch(search: Record<string, unknown>): PropertyFilters {
  return parsePropertyFilters({ ...search, agency: undefined });
}

export const Route = createFileRoute('/_protegido/mis-inmuebles')({
  validateSearch: parseSearch,
  beforeLoad: ({ context }) => {
    assertCan(context.me, 'property.read', 'network');
    if (!context.me.membership?.agencyId) {
      throw redirect({ to: '/inmuebles', replace: true });
    }
  },
  component: MyPropertiesRoute,
});

function MyPropertiesRoute() {
  return <MyPropertiesScreen filters={parseSearch(Route.useSearch())} />;
}
