import { useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { es } from '@/lib/i18n/es';
import { PropertyResults, type FilterChangeOptions } from '../components/PropertyResults';
import type { PropertyFilters } from '../model';

/** Búsqueda de inmuebles de la red; los filtros y la página viven en la URL. */
export function PropertiesListScreen({ filters }: { filters: PropertyFilters }) {
  const navigate = useNavigate();
  const onChange = useCallback(
    (next: PropertyFilters, options: FilterChangeOptions = {}) =>
      void navigate({
        to: '/inmuebles',
        search: next,
        replace: options.replace ?? false,
        state: (previous) => ({ ...previous, fromNextPage: options.fromNextPage === true }),
      }),
    [navigate],
  );
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader title={es.properties.list.title} />
      <PropertyResults filters={filters} onChange={onChange} />
    </div>
  );
}
