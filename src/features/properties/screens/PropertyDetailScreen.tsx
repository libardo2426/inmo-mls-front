import { Link, useNavigate } from '@tanstack/react-router';
import { DataTable, type Column } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Section } from '@/components/shared/Section';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useFormatNumber } from '@/lib/format';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useCan, useMe } from '@/lib/permissions';
import type { PropertyDetail } from '../api/property-detail-schema';
import { PropertyDetailsTab } from '../components/PropertyDetailsTab';
import { PropertyGallery } from '../components/PropertyGallery';
import { PropertySummaryPanel } from '../components/PropertySummaryPanel';
import { formatHistoryValue } from '../history';
import { useAgencyDirectory } from '../hooks/useAgencyDirectory';
import { useProperty } from '../hooks/useProperty';
import { DETAIL_TABS, type DetailSearch, type DetailTab } from '../model';

type HistoryEntry = PropertyDetail['history'][number];
type PropertyDocument = PropertyDetail['documents'][number];

const text = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

/** Ficha de un inmueble. `search` trae la pestaña y los filtros para volver al listado. */
export function PropertyDetailScreen({
  propertyId,
  search,
}: {
  propertyId: string;
  search: DetailSearch;
}) {
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  const locale = useMe().config.locale;
  const can = useCan();
  const query = useProperty(propertyId);
  const directory = useAgencyDirectory({ enabled: can('agency.list') });
  const property = query.data;

  const { tab = 'details', from, ...filters } = search;
  const back =
    from === 'mine' ? (
      <Link to="/mis-inmuebles" className="type-data underline">
        {text.back}
      </Link>
    ) : (
      <Link to="/inmuebles" search={filters} className="type-data underline">
        {text.back}
      </Link>
    );

  if (query.isPending) {
    return (
      <div role="status" aria-label={es.states.loading} className="flex flex-col gap-3 p-6">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
    );
  }

  if (!property) {
    const error = query.error;
    return (
      <div className="flex flex-col gap-2 p-6">
        {back}
        {error instanceof ApiError && error.code === 'property_not_found' ? (
          <EmptyState title={text.notFound} />
        ) : error instanceof ApiError && error.status === 403 ? (
          <ForbiddenState />
        ) : (
          <ErrorState error={error} onRetry={() => void query.refetch()} />
        )}
      </div>
    );
  }

  const agencyName = (id: string | null) =>
    (id ? directory.byId.get(id) : undefined) ?? es.properties.unknownAgency;

  const historyColumns: Column<HistoryEntry>[] = [
    { id: 'date', header: text.history.columns.date, cell: (h) => formatDate(h.changedAt) },
    {
      id: 'field',
      header: text.history.columns.field,
      cell: (h) => lookup(text.history.fields, h.field),
    },
    {
      id: 'change',
      header: text.history.columns.change,
      cell: (h) =>
        `${formatHistoryValue(h.field, h.oldValue, locale)} → ${formatHistoryValue(h.field, h.newValue, locale)}`,
    },
    { id: 'agency', header: text.history.columns.agency, cell: (h) => agencyName(h.agencyId) },
  ];
  const documentColumns: Column<PropertyDocument>[] = [
    { id: 'name', header: text.documents.columns.name, cell: (d) => d.fileName },
    {
      id: 'kind',
      header: text.documents.columns.kind,
      cell: (d) => lookup(text.documents.kinds, d.kind),
    },
    {
      id: 'visibility',
      header: text.documents.columns.visibility,
      cell: (d) => lookup(text.documents.visibility, d.visibility),
    },
    {
      id: 'size',
      header: text.documents.columns.size,
      cell: (d) => `${formatNumber(Math.max(1, Math.round(d.size / 1024)))} KB`,
    },
    { id: 'date', header: text.documents.columns.date, cell: (d) => formatDate(d.createdAt) },
  ];

  const changeTab = (next: string) =>
    void navigate({
      to: '/inmuebles/$propertyId',
      params: { propertyId },
      search: { ...search, tab: next as DetailTab },
      replace: true,
    });

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader title={property.uniqueIdentifier} backLink={back} />
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        <PropertyGallery photos={property.media.photos} />
        <PropertySummaryPanel property={property} />
      </div>
      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList className="max-w-full overflow-x-auto">
          {DETAIL_TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {text.tabs[key]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="details">
          <PropertyDetailsTab property={property} />
        </TabsContent>
        <TabsContent value="history">
          <Section title={text.sections.history}>
            <DataTable
              columns={historyColumns}
              rows={property.history}
              getRowKey={(h) => `${h.changedAt}-${h.field}`}
              caption={text.history.caption}
              empty={{ title: text.history.empty }}
            />
          </Section>
        </TabsContent>
        <TabsContent value="documents">
          <Section title={text.sections.documents}>
            <DataTable
              columns={documentColumns}
              rows={property.documents}
              getRowKey={(d) => d.id}
              caption={text.documents.caption}
              empty={{ title: text.documents.empty }}
            />
          </Section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
