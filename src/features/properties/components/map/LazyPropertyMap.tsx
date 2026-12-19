import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { es } from '@/lib/i18n/es';
import type { PropertyMapProps } from './map-props';

// MapLibre pesa mucho: solo se descarga cuando se pide la vista de mapa.
const PropertyMap = lazy(() => import('./PropertyMap'));

export function LazyPropertyMap(props: PropertyMapProps) {
  return (
    <Suspense
      fallback={
        <div role="status" aria-label={es.states.loading} className="h-full min-h-72">
          <Skeleton className="h-full min-h-72 w-full" />
        </div>
      }
    >
      <PropertyMap {...props} />
    </Suspense>
  );
}
