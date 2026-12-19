import { Link } from '@tanstack/react-router';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { es } from '@/lib/i18n/es';
import { ApiError } from '@/lib/http';
import { editableSections, type EditSearch } from '../edit-model';
import { useProperty } from '../hooks/useProperty';

const t = es.properties.edit;

/** Edición de un inmueble por secciones; cada sección depende de su propio `allowedActions`. */
export function EditPropertyScreen({ propertyId }: { propertyId: string; search: EditSearch }) {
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
  if (editableSections(property.allowedActions).length === 0) return <ForbiddenState />;
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title={t.title(property.uniqueIdentifier)}
        backLink={
          <Link to="/inmuebles/$propertyId" params={{ propertyId }} className="text-sm underline">
            {t.back}
          </Link>
        }
      />
    </div>
  );
}
