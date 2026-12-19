import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { PropertyDetailsTab } from '../components/PropertyDetailsTab';
import { PropertyDocumentsTab } from '../components/PropertyDocumentsTab';
import { PropertyGallery } from '../components/PropertyGallery';
import { MandatesTab } from '../components/mandates/MandatesTab';
import { LifecyclePanel } from '../components/lifecycle/LifecyclePanel';
import { PropertySummaryPanel } from '../components/PropertySummaryPanel';
import { PropertyTimeline } from '../components/PropertyTimeline';
import { ReportPropertyDialog } from '../components/ReportPropertyDialog';
import type { PropertyDetail } from '../api/property-detail-schema';
import { editableSections } from '../edit-model';
import { useProperty } from '../hooks/useProperty';
import { canReportProperty } from '../report-rules';
import { DETAIL_TABS, type DetailSearch, type DetailTab } from '../model';

const text = es.properties.detail;

/** Ficha de un inmueble. `search` trae la pestaña y los filtros para volver al listado. */
export function PropertyDetailScreen({
  propertyId,
  search,
  renderActions,
}: {
  propertyId: string;
  search: DetailSearch;
  /** Acciones de otros módulos (p. ej. solicitudes), que arma la ruta porque una feature no importa de otra. */
  renderActions?: (property: PropertyDetail) => ReactNode;
}) {
  const navigate = useNavigate();
  const me = useMe();
  const query = useProperty(propertyId);
  const property = query.data;

  const { tab = 'details', from, ...filters } = search;
  const back =
    from === 'mine' ? (
      <Link to="/mis-inmuebles" search={filters} className="type-data underline">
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
        <PropertySummaryPanel
          property={property}
          actions={
            <>
              {editableSections(property.allowedActions).length > 0 ? (
                <Button asChild size="sm">
                  <Link
                    to="/inmuebles/$propertyId/editar"
                    params={{ propertyId }}
                    search={{ seccion: 'datos' }}
                  >
                    {text.actions.update}
                  </Link>
                </Button>
              ) : null}
              <LifecyclePanel property={property} />
              {renderActions?.(property)}
              {canReportProperty(me, property) ? (
                <ReportPropertyDialog key={propertyId} propertyId={propertyId} />
              ) : null}
            </>
          }
        />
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
        <TabsContent value="mandates">
          <MandatesTab property={property} />
        </TabsContent>
        <TabsContent value="history">
          <PropertyTimeline property={property} />
        </TabsContent>
        <TabsContent value="documents">
          <PropertyDocumentsTab documents={property.documents} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
