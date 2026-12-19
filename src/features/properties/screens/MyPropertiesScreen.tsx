import { Link, useNavigate } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';
import { useCan, useMe } from '@/lib/permissions';
import { PropertyResults, type FilterChangeOptions } from '../components/PropertyResults';
import type { PropertyFilters } from '../model';

const LINK_SEARCH = { from: 'mine' };

/** Inmuebles con encargo vigente de la inmobiliaria de la sesión. */
export function MyPropertiesScreen({ filters: search }: { filters: PropertyFilters }) {
  const navigate = useNavigate();
  const agencyId = useMe().membership?.agencyId;
  const can = useCan();
  const key = JSON.stringify(search);
  // Referencia estable mientras la URL no cambie.
  const filters = useMemo(() => JSON.parse(key) as PropertyFilters, [key]);
  const onChange = useCallback(
    (next: PropertyFilters, options: FilterChangeOptions = {}) =>
      void navigate({
        to: '/mis-inmuebles',
        search: next,
        replace: options.replace ?? false,
        state: (previous) => ({ ...previous, fromNextPage: options.fromNextPage === true }),
      }),
    [navigate],
  );
  // La ruta redirige antes de llegar aquí si no hay inmobiliaria.
  if (!agencyId) return null;
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader
        title={es.properties.mine.title}
        actions={
          can('property.create', 'agency') ? (
            <Button asChild size="sm">
              <Link to="/inmuebles/nuevo" search={{ paso: 'ubicacion' }}>
                {es.nav.newProperty}
              </Link>
            </Button>
          ) : null
        }
      />
      <PropertyResults
        filters={filters}
        onChange={onChange}
        hideAgencyFilter
        fixedAgencyId={agencyId}
        linkSearch={LINK_SEARCH}
      />
    </div>
  );
}
