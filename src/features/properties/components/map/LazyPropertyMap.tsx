import { Component, lazy, Suspense, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { es } from '@/lib/i18n/es';
import type { PropertyMapProps } from './map-props';

// MapLibre pesa mucho: solo se descarga cuando se pide la vista de mapa.
const PropertyMap = lazy(() => import('./PropertyMap'));

/** Recoge el fallo del chunk, de WebGL o del estilo: el listado sigue funcionando. */
class MapBoundary extends Component<
  { onShowList: () => void; children: ReactNode },
  { error: unknown }
> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error('map') };
  }

  render() {
    if (this.state.error === null) return this.props.children;
    return (
      <section
        role="alert"
        className="flex h-full min-h-72 flex-col items-start gap-3 rounded-xl border p-8"
      >
        <h2 className="type-section-title">{es.properties.map.failed}</h2>
        <Button variant="outline" onClick={this.props.onShowList}>
          {es.properties.map.showList}
        </Button>
      </section>
    );
  }
}

export function LazyPropertyMap(props: PropertyMapProps) {
  return (
    <MapBoundary onShowList={props.onShowList}>
      <Suspense
        fallback={
          <div role="status" aria-label={es.states.loading} className="h-full min-h-72">
            <Skeleton className="h-full min-h-72 w-full" />
          </div>
        }
      >
        <PropertyMap {...props} />
      </Suspense>
    </MapBoundary>
  );
}
