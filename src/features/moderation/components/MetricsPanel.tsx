import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { Section } from '@/components/shared/Section';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useFormatNumber } from '@/lib/format';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useModerationMetrics } from '../hooks/useModerationMetrics';
import type { ModerationFilters } from '../model';

const text = es.moderation.metrics;

function Stat({ label, value, to }: { label: string; value: string; to?: ModerationFilters }) {
  const body: ReactNode = (
    <Card size="sm" className="h-full gap-1 px-3">
      <span className="text-text-muted text-xs">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{value}</span>
    </Card>
  );
  return to ? (
    <Link
      to="/moderacion"
      search={to}
      className="focus-visible:ring-ring rounded-xl outline-none focus-visible:ring-2"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-4';

/** Estado de la red para el personal del MLS (`GET /v1/moderation/metrics`). */
export function MetricsPanel() {
  const query = useModerationMetrics();
  const format = useFormatNumber();
  const data = query.data;

  let content: ReactNode;
  if (query.isPending) {
    content = (
      <div role="status" aria-label={es.states.loading} className={GRID}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  } else if (!data) {
    content =
      query.error instanceof ApiError && query.error.status === 403 ? (
        <ForbiddenState />
      ) : (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      );
  } else {
    const labels: Record<string, string> = es.properties.status;
    // Los estados conocidos aparecen siempre (en 0 si faltan); uno nuevo se muestra crudo.
    const statuses = [
      ...new Set([...Object.keys(labels), ...Object.keys(data.propertiesByStatus)]),
    ];
    content = (
      <>
        <div className={GRID}>
          <Stat label={text.activeAgencies} value={format(data.activeAgencies)} />
          <Stat
            label={text.openReports}
            value={format(data.reports.open)}
            to={{ kind: 'report', state: 'pending' }}
          />
          <Stat
            label={text.pendingDuplicates}
            value={format(data.pendingDuplicates)}
            to={{ kind: 'duplicate', state: 'pending' }}
          />
        </div>
        <h3 className="mt-2 text-sm font-medium">{text.propertiesByStatus}</h3>
        <div className={GRID}>
          {statuses.map((status) => (
            <Stat
              key={status}
              label={labels[status] ?? status}
              value={format(data.propertiesByStatus[status] ?? 0)}
            />
          ))}
        </div>
      </>
    );
  }

  return <Section title={text.title}>{content}</Section>;
}
