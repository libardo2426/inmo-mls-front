import { createFileRoute } from '@tanstack/react-router';
import { NewPropertyScreen } from '@/features/properties/screens/NewPropertyScreen';
import { parseWizardSearch } from '@/features/properties/property-form';
import { assertCan } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/inmuebles/nuevo')({
  validateSearch: parseWizardSearch,
  beforeLoad: ({ context }) => assertCan(context.me, 'property.create', 'agency'),
  component: NewPropertyRoute,
});

function NewPropertyRoute() {
  // Se normaliza otra vez: el router conserva claves que `validateSearch` descarta.
  const { paso } = parseWizardSearch(Route.useSearch());
  return <NewPropertyScreen paso={paso} />;
}
