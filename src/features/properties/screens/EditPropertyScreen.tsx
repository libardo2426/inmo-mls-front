import { Link, useNavigate } from '@tanstack/react-router';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { DataSection } from '../components/edit/DataSection';
import { DocumentsSection } from '../components/edit/DocumentsSection';
import { DuplicatesAlert } from '../components/edit/DuplicatesAlert';
import { MediaSection } from '../components/edit/MediaSection';
import { PricingSection } from '../components/edit/PricingSection';
import {
  editableSections,
  toEditSearchInput,
  type EditSearch,
  type EditSection,
} from '../edit-model';
import { useProperty } from '../hooks/useProperty';

const t = es.properties.edit;

/** Edición de un inmueble por secciones; cada sección depende de su propio `allowedActions`. */
export function EditPropertyScreen({
  propertyId,
  search,
}: {
  propertyId: string;
  search: EditSearch;
}) {
  const navigate = useNavigate();
  const query = useProperty(propertyId);
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-4 p-4 md:p-6" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 403) return <ForbiddenState />;
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const property = query.data;
  const sections = editableSections(property.allowedActions);
  const first = sections[0];
  if (!first) return <ForbiddenState />;
  const active = sections.includes(search.seccion) ? search.seccion : first;

  const go = (next: Partial<EditSearch>) =>
    void navigate({
      to: '/inmuebles/$propertyId/editar',
      params: { propertyId },
      search: toEditSearchInput({ ...search, seccion: active, ...next }),
      replace: true,
    });

  return (
    <div className="flex max-w-5xl flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title={t.title(property.uniqueIdentifier)}
        backLink={
          <Link to="/inmuebles/$propertyId" params={{ propertyId }} className="text-sm underline">
            {t.back}
          </Link>
        }
      />
      {search.duplicados.length > 0 ? (
        <DuplicatesAlert ids={search.duplicados} onDismiss={() => go({ duplicados: [] })} />
      ) : null}
      <Tabs value={active} onValueChange={(value) => go({ seccion: value as EditSection })}>
        <TabsList aria-label={t.sectionsLabel} className="max-w-full justify-start overflow-x-auto">
          {sections.map((section) => (
            <TabsTrigger key={section} value={section}>
              {t.sections[section]}
            </TabsTrigger>
          ))}
        </TabsList>
        {sections.includes('datos') ? (
          <TabsContent value="datos" forceMount hidden={active !== 'datos'} className="pt-4">
            <DataSection property={property} />
          </TabsContent>
        ) : null}
        {sections.includes('precios') ? (
          <TabsContent value="precios" forceMount hidden={active !== 'precios'} className="pt-4">
            <PricingSection property={property} />
          </TabsContent>
        ) : null}
        {sections.includes('fotos') ? (
          <TabsContent value="fotos" forceMount hidden={active !== 'fotos'} className="pt-4">
            <MediaSection property={property} />
          </TabsContent>
        ) : null}
        {sections.includes('documentos') ? (
          <TabsContent
            value="documentos"
            forceMount
            hidden={active !== 'documentos'}
            className="pt-4"
          >
            <DocumentsSection property={property} />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
