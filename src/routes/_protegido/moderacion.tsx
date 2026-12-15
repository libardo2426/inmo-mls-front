import { createFileRoute } from '@tanstack/react-router';
import { parseModerationFilters, type ModerationFilters } from '@/features/moderation/model';
import { ModerationScreen } from '@/features/moderation/screens/ModerationScreen';
import { assertCan } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/moderacion')({
  validateSearch: (search: Record<string, unknown>): ModerationFilters =>
    parseModerationFilters(search),
  beforeLoad: ({ context }) => assertCan(context.me, 'moderation.read', 'network'),
  component: ModerationRoute,
});

function ModerationRoute() {
  // El router conserva las claves que `validateSearch` descarta: se normaliza otra vez para que
  // un valor inválido de la URL nunca llegue al backend.
  const filters = parseModerationFilters(Route.useSearch());
  return <ModerationScreen filters={filters} />;
}
