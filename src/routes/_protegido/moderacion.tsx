import { createFileRoute } from '@tanstack/react-router';
import { parseModerationFilters, type ModerationFilters } from '@/features/moderation/model';
import { assertCan } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/moderacion')({
  validateSearch: (search: Record<string, unknown>): ModerationFilters =>
    parseModerationFilters(search),
  beforeLoad: ({ context }) => assertCan(context.me, 'moderation.read', 'network'),
  component: ModerationRoute,
});

function ModerationRoute() {
  return null;
}
