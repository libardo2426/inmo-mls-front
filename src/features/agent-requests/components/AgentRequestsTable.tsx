import { Link } from '@tanstack/react-router';
import { DataTable, type Column } from '@/components/shared/DataTable';
import type { AgentRequest } from '@/lib/api/schemas';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import type { Inbox } from '../api/agent-requests-api';
import { AgentRequestStatusBadge } from './AgentRequestStatusBadge';

const t = es.agentRequests;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

type Props = {
  inbox: Inbox;
  rows: readonly AgentRequest[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  emptyTitle: string;
};

/** Solicitudes de una bandeja. En móvil las columnas secundarias se ocultan. */
export function AgentRequestsTable({ inbox, rows, isLoading, error, onRetry, emptyTitle }: Props) {
  const formatDate = useFormatDate();
  const secondary = 'hidden md:table-cell';
  const columns: Column<AgentRequest>[] = [
    {
      id: 'request',
      header: t.columns.request,
      cell: (r) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            to="/inmuebles/$propertyId"
            params={{ propertyId: r.propertyId }}
            className="type-data font-medium underline"
          >
            {r.propertyUniqueIdentifier}
          </Link>
          <p className="type-data line-clamp-2 wrap-break-word">{r.message}</p>
        </div>
      ),
    },
    {
      id: 'kind',
      header: t.columns.kind,
      className: secondary,
      cell: (r) => lookup(t.kinds, r.kind),
    },
    {
      id: 'response',
      header: t.columns.response,
      className: secondary,
      cell: (r) => <p className="line-clamp-2 wrap-break-word">{r.response ?? ''}</p>,
    },
    {
      id: 'visit',
      header: t.columns.proposedVisit,
      className: secondary,
      cell: (r) => (r.proposedVisitAt ? formatDate(r.proposedVisitAt) : ''),
    },
    {
      id: 'status',
      header: t.columns.status,
      cell: (r) => <AgentRequestStatusBadge status={r.status} />,
    },
    {
      id: 'createdAt',
      header: t.columns.createdAt,
      className: secondary,
      cell: (r) => formatDate(r.createdAt),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowKey={(r) => r.id}
      caption={t.caption[inbox === 'received' ? 'received' : 'sent']}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      empty={{ title: emptyTitle }}
    />
  );
}
