import { useNavigate } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { es } from '@/lib/i18n/es';
import { LazyPropertyMap } from '../components/map/LazyPropertyMap';
import { PropertyResults, type FilterChangeOptions } from '../components/PropertyResults';
import { withFilterChange, type PropertyFilters } from '../model';

export type ListView = 'lista' | 'mapa';

/** Búsqueda de inmuebles de la red; los filtros, la zona, la vista y la página viven en la URL. */
export function PropertiesListScreen({
  filters,
  vista = 'lista',
}: {
  filters: PropertyFilters;
  vista?: ListView;
}) {
  const navigate = useNavigate();
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const go = useCallback(
    (next: PropertyFilters, view: ListView, options: FilterChangeOptions = {}) =>
      void navigate({
        to: '/inmuebles',
        search: view === 'mapa' ? { ...next, vista: view } : next,
        replace: options.replace ?? false,
        state: (previous) => ({ ...previous, fromNextPage: options.fromNextPage === true }),
      }),
    [navigate],
  );
  const onChange = useCallback(
    (next: PropertyFilters, options: FilterChangeOptions = {}) => go(next, vista, options),
    [go, vista],
  );
  const cleared = { bbox: undefined, near: undefined, radiusM: undefined };
  // Un resaltado desde el mapa lleva la tarjeta a la vista.
  const highlightFromMap = (id: string | null) => {
    setHighlightedId(id);
    if (id) document.getElementById(`property-card-${id}`)?.scrollIntoView?.({ block: 'nearest' });
  };

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader title={es.properties.list.title} />
      <PropertyResults
        filters={filters}
        onChange={onChange}
        mapView={{
          vista,
          onVistaChange: (next) => go(filters, next),
          highlightedId,
          onHighlight: setHighlightedId,
          renderMap: (items) => (
            <LazyPropertyMap
              items={items}
              filters={filters}
              highlightedId={highlightedId}
              onHighlight={highlightFromMap}
              onSearchArea={(bbox) => go(withFilterChange(filters, { ...cleared, bbox }), vista)}
              onSearchNear={(near, radiusM) =>
                go(withFilterChange(filters, { ...cleared, near, radiusM }), vista)
              }
              onClearArea={() => go(withFilterChange(filters, cleared), vista)}
              onShowList={() => go(filters, 'lista')}
            />
          ),
        }}
      />
    </div>
  );
}
