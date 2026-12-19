import { useCanGoBack, useRouter, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { CursorPagination } from '@/components/shared/CursorPagination';
import { PageHeader } from '@/components/shared/PageHeader';
import { NativeSelect } from '@/components/ui/native-select';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { Inbox } from '../api/agent-requests-api';
import { AgentRequestsTable } from '../components/AgentRequestsTable';
import { useAgentRequests } from '../hooks/useAgentRequests';
import { availableInboxes } from '../request-rules';
import { effectiveStatus, resolveInbox, type AgentRequestsSearch } from '../search';

const t = es.agentRequests;
const OPTIONS = ['new', 'answered', 'closed', 'todas'] as const;

export type SearchChange = { replace?: boolean; fromNextPage?: boolean };

type Props = {
  search: AgentRequestsSearch;
  onChange: (next: AgentRequestsSearch, options?: SearchChange) => void;
};

/** Bandejas Recibidas y Enviadas; bandeja, estado y cursor viven en la URL. */
export function AgentRequestsScreen({ search, onChange }: Props) {
  const me = useMe();
  const router = useRouter();
  const historyCanGoBack = useCanGoBack();
  const fromNextPage = useRouterState({
    select: (state) => (state.location.state as { fromNextPage?: boolean }).fromNextPage === true,
  });
  const inboxes = availableInboxes(me);
  const inbox: Inbox | null = resolveInbox(search.bandeja, inboxes);
  const bandeja: AgentRequestsSearch['bandeja'] = inbox === 'sent' ? 'enviadas' : 'recibidas';
  const status = effectiveStatus(bandeja, search.estado);
  const query = useAgentRequests(inbox ?? 'received', { status, cursor: search.cursor });

  // Un cursor de un enlace guardado puede haber dejado de valer: se vuelve a la primera página.
  const staleCursor =
    search.cursor !== undefined &&
    query.error instanceof ApiError &&
    query.error.code === 'invalid_cursor';
  useEffect(() => {
    if (staleCursor)
      onChange({ bandeja, ...(search.estado ? { estado: search.estado } : {}) }, { replace: true });
  }, [staleCursor, bandeja, search.estado, onChange]);

  if (!inbox) return null;
  const selected = search.estado ?? (bandeja === 'recibidas' ? 'new' : 'todas');

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader title={t.title} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={inbox}
          onValueChange={(next) =>
            onChange({ bandeja: next === 'sent' ? 'enviadas' : 'recibidas' })
          }
        >
          <TabsList aria-label={t.tabsLabel}>
            {inboxes.map((key) => (
              <TabsTrigger key={key} value={key}>
                {t.tabs[key]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-col gap-1">
          <Label htmlFor="agent-requests-status">{t.filters.status}</Label>
          <NativeSelect
            id="agent-requests-status"
            value={selected}
            onChange={(event) =>
              onChange({ bandeja, estado: event.target.value as (typeof OPTIONS)[number] })
            }
          >
            {OPTIONS.map((value) => (
              <option key={value} value={value}>
                {t.filters.options[value]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <AgentRequestsTable
        inbox={inbox}
        rows={query.data?.items ?? []}
        isLoading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        emptyTitle={status === 'new' ? t.empty.new : t.empty.other}
      />
      {query.isSuccess ? (
        <CursorPagination
          canGoBack={fromNextPage && historyCanGoBack}
          showFirst={search.cursor !== undefined}
          nextCursor={query.data.nextCursor}
          disabled={query.isPlaceholderData}
          onPrevious={() => router.history.back()}
          onFirst={() => onChange({ bandeja, ...(search.estado ? { estado: search.estado } : {}) })}
          onNext={(cursor) => onChange({ ...search, bandeja, cursor }, { fromNextPage: true })}
        />
      ) : null}
    </div>
  );
}
