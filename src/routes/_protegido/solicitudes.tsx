import { createFileRoute } from '@tanstack/react-router';
import { useCallback } from 'react';
import { AgentRequestsScreen } from '@/features/agent-requests/screens/AgentRequestsScreen';
import { availableInboxes } from '@/features/agent-requests/request-rules';
import {
  agentRequestsSearchSchema,
  type AgentRequestsSearch,
} from '@/features/agent-requests/search';
import { PermissionDeniedError } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/solicitudes')({
  validateSearch: (search) => agentRequestsSearchSchema.parse(search),
  beforeLoad: ({ context }) => {
    // Las solicitudes son de una inmobiliaria: sin ella, o sin ninguna bandeja, no hay nada que mostrar.
    if (!context.me.membership?.agencyId || availableInboxes(context.me).length === 0) {
      throw new PermissionDeniedError();
    }
  },
  component: AgentRequestsRoute,
});

function AgentRequestsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const onChange = useCallback(
    (next: AgentRequestsSearch, options: { replace?: boolean; fromNextPage?: boolean } = {}) =>
      void navigate({
        search: next,
        replace: options.replace ?? false,
        state: (previous) => ({ ...previous, fromNextPage: options.fromNextPage === true }),
      }),
    [navigate],
  );
  return <AgentRequestsScreen search={search} onChange={onChange} />;
}
