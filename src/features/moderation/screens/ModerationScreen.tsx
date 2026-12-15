import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { DataTable, type Column } from '@/components/shared/DataTable';
import { PageHeader } from '@/components/shared/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ModerationItem } from '@/lib/api/schemas';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { ModerationDetailSheet } from '../components/ModerationDetailSheet';
import { ModerationStatusBadge } from '../components/ModerationStatusBadge';
import { useModerationQueue } from '../hooks/useModerationQueue';
import {
  KIND_FILTERS,
  STATE_FILTERS,
  parseModerationFilters,
  type ModerationFilters,
} from '../model';

const text = es.moderation.list;

const columns = (
  formatDate: (iso: string) => string,
  onSelect: (item: ModerationItem) => void,
): Column<ModerationItem>[] => [
  {
    id: 'kind',
    header: text.columns.kind,
    cell: (item) => (
      <Button variant="link" className="h-auto p-0" onClick={() => onSelect(item)}>
        {es.moderation.kinds[item.kind]}
      </Button>
    ),
  },
  {
    id: 'reason',
    header: text.columns.reason,
    cell: (item) => (item.reason ? es.moderation.reasons[item.reason] : '—'),
  },
  {
    id: 'message',
    header: text.columns.message,
    cell: (item) =>
      item.message ? (
        <span className="block max-w-64 truncate" title={item.message}>
          {item.message}
        </span>
      ) : (
        '—'
      ),
  },
  {
    id: 'status',
    header: text.columns.status,
    cell: (item) => <ModerationStatusBadge status={item.status} />,
  },
  { id: 'createdAt', header: text.columns.createdAt, cell: (item) => formatDate(item.createdAt) },
];

/** Cola de reportes y posibles duplicados; los filtros viven en la URL. */
export function ModerationScreen({ filters }: { filters: ModerationFilters }) {
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const query = useModerationQueue(filters);
  const [selected, setSelected] = useState<ModerationItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const kindId = useId();
  const select = (item: ModerationItem) => {
    setNotice(null);
    setSelected(item);
  };
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];

  const setFilters = (next: Partial<Record<keyof ModerationFilters, string>>) =>
    void navigate({ to: '/moderacion', search: parseModerationFilters({ ...filters, ...next }) });

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={text.title} />
      {notice ? (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1 sm:max-w-xs">
        <Label htmlFor={kindId}>{text.kindLabel}</Label>
        <NativeSelect
          id={kindId}
          value={filters.kind}
          onChange={(event) => setFilters({ kind: event.target.value })}
        >
          {KIND_FILTERS.map((kind) => (
            <option key={kind} value={kind}>
              {text.kinds[kind]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <Tabs value={filters.state} onValueChange={(state) => setFilters({ state: String(state) })}>
        <TabsList aria-label={text.stateLabel}>
          {STATE_FILTERS.map((state) => (
            <TabsTrigger key={state} value={state}>
              {text.states[state]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={filters.state}>
          <DataTable
            columns={columns(formatDate, select)}
            rows={rows}
            getRowKey={(item) => `${item.kind}-${item.id}`}
            caption={text.caption}
            isLoading={query.isPending}
            error={query.error}
            onRetry={() =>
              void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())
            }
            empty={{ title: text.empty[filters.state] }}
            onRowActivate={select}
            hasMore={query.hasNextPage}
            onLoadMore={() => void query.fetchNextPage()}
            isLoadingMore={query.isFetchingNextPage}
          />
        </TabsContent>
      </Tabs>
      {selected ? (
        <ModerationDetailSheet
          item={selected}
          onClose={() => setSelected(null)}
          onClosedCase={(message) => {
            setSelected(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}
