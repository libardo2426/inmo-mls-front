import { useCanGoBack, useRouter, useRouterState } from '@tanstack/react-router';
import { SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { ForbiddenState } from '@/components/shared/ForbiddenState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/use-mobile';
import type { PropertyListItem } from '@/lib/api/schemas';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useCan } from '@/lib/permissions';
import { useProperties } from '../hooks/useProperties';
import { PROPERTY_SORTS, withFilterChange, type PropertyFilters } from '../model';
import { CursorPagination } from '@/components/shared/CursorPagination';
import { PropertyCard } from './PropertyCard';
import { PropertyFiltersPanel } from './PropertyFiltersPanel';
import { ALL } from './PropertyFiltersPanel';

const t = es.properties.search;

export type FilterChangeOptions = { replace?: boolean; fromNextPage?: boolean };

/** Vista de mapa opcional: la pone la pantalla que la ofrece; el mapa se arma con los resultados. */
export type MapViewControls = {
  vista: 'lista' | 'mapa';
  onVistaChange: (vista: 'lista' | 'mapa') => void;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  renderMap: (items: PropertyListItem[]) => ReactNode;
};

type Props = {
  filters: PropertyFilters;
  onChange: (next: PropertyFilters, options?: FilterChangeOptions) => void;
  hideAgencyFilter?: boolean;
  /** Inmobiliaria impuesta por la pantalla: va a la API, nunca a la URL. */
  fixedAgencyId?: string;
  /** Claves que se suman al enlace de cada ficha (p. ej. `from`). */
  linkSearch?: Record<string, unknown>;
  /** Si se da, se ofrece el selector Lista | Mapa. */
  mapView?: MapViewControls;
};

function SearchBox({ value, onSubmit }: { value: string; onSubmit: (value: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [last, setLast] = useState(value);
  const [tooShort, setTooShort] = useState(false);
  if (value !== last) {
    setLast(value);
    setText(value);
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const short = text.trim().length === 1;
    setTooShort(short);
    if (!short) onSubmit(text);
  };
  return (
    <form role="search" onSubmit={submit} className="flex min-w-0 flex-1 flex-wrap gap-2">
      <label htmlFor={id} className="sr-only">
        {t.query}
      </label>
      <Input
        id={id}
        type="search"
        className="min-w-0 flex-1"
        aria-invalid={tooShort}
        aria-describedby={tooShort ? `${id}-error` : undefined}
        placeholder={t.queryPlaceholder}
        maxLength={200}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit" variant="outline" size="icon" aria-label={t.submit}>
        <SearchIcon aria-hidden="true" />
      </Button>
      {tooShort ? (
        <p id={`${id}-error`} role="alert" className="text-destructive w-full text-xs">
          {t.invalid.query}
        </p>
      ) : null}
    </form>
  );
}

/** Buscador, orden, filtros, tarjetas y paginación. Lo usan la búsqueda y «Mis inmuebles». */
export function PropertyResults({
  filters,
  onChange,
  hideAgencyFilter = false,
  fixedAgencyId,
  linkSearch = {},
  mapView,
}: Props) {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const router = useRouter();
  const historyCanGoBack = useCanGoBack();
  const fromNextPage = useRouterState({
    select: (state) => (state.location.state as { fromNextPage?: boolean }).fromNextPage === true,
  });
  const can = useCan();
  const query = useProperties(fixedAgencyId ? { ...filters, agency: fixedAgencyId } : filters);

  // Un cursor de un enlace guardado puede haber dejado de valer: se vuelve a la primera página.
  const staleCursor =
    filters.cursor !== undefined &&
    query.error instanceof ApiError &&
    query.error.code === 'invalid_cursor';
  useEffect(() => {
    if (staleCursor) onChange(withFilterChange(filters, {}), { replace: true });
  }, [staleCursor, filters, onChange]);

  const panel = (
    <PropertyFiltersPanel
      // Se vuelve a montar si la URL cambia por fuera: el borrador parte siempre de ella.
      key={JSON.stringify(filters)}
      filters={filters}
      showAgency={can('agency.list') && !hideAgencyFilter}
      onApply={(patch) => {
        setOpen(false);
        onChange(withFilterChange(filters, patch));
      }}
      onClear={() => {
        setOpen(false);
        onChange(withFilterChange({}, { q: filters.q }));
      }}
    />
  );

  const sorts = PROPERTY_SORTS.filter(
    (sort) =>
      (sort !== 'relevance' || filters.q !== undefined) &&
      (!sort.startsWith('price_') || filters.operation !== undefined),
  );

  const body = () => {
    if (query.isPending || staleCursor) {
      return (
        <div
          role="status"
          aria-label={es.states.loading}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
        >
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className="h-64 w-full" />
          ))}
        </div>
      );
    }
    if (query.isError) {
      return query.error instanceof ApiError && query.error.status === 403 ? (
        <ForbiddenState />
      ) : (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      );
    }
    const items = query.data.items;
    const inMap = mapView?.vista === 'mapa';
    const results =
      items.length === 0 ? (
        <EmptyState
          title={es.properties.list.emptyTitle}
          description={es.properties.list.emptyHelp}
        />
      ) : (
        <ul aria-label={t.results} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((property) => (
            <li key={property.id} className="grid">
              <PropertyCard
                property={property}
                search={{ ...filters, ...linkSearch }}
                highlighted={mapView?.highlightedId === property.id}
                {...(mapView ? { onHighlight: mapView.onHighlight } : {})}
              />
            </li>
          ))}
        </ul>
      );
    if (!mapView || !inMap) return results;
    const map = mapView.renderMap(items);
    return (
      <div className="flex flex-col gap-3">
        <p role="status" aria-live="polite" className="sr-only">
          {es.properties.map.count(items.length)}
        </p>
        {query.data.nextCursor ? (
          <p className="type-data text-text-muted">{es.properties.map.moreResults}</p>
        ) : null}
        {isMobile ? (
          <>
            <Button
              variant="outline"
              className="self-start"
              onClick={() => mapView.onVistaChange('lista')}
            >
              {es.properties.map.showList}
            </Button>
            <div className="h-[70dvh]">{map}</div>
          </>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <div className="min-w-0">{results}</div>
            <div className="h-[60dvh] lg:sticky lg:top-4 lg:h-[calc(100dvh-8rem)]">{map}</div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchBox
          value={filters.q ?? ''}
          onSubmit={(q) => onChange(withFilterChange(filters, { q }))}
        />
        <div className="flex gap-2">
          <Select
            value={filters.sort ?? ALL}
            onValueChange={(sort) =>
              onChange(withFilterChange(filters, { sort: sort === ALL ? undefined : sort }))
            }
          >
            <SelectTrigger aria-label={t.sort} className="min-w-0 flex-1 sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t.defaultSort}</SelectItem>
              {sorts.map((sort) => (
                <SelectItem key={sort} value={sort}>
                  {t.sorts[sort]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mapView ? (
            <div role="group" aria-label={es.properties.map.viewLabel} className="flex gap-1">
              {(['lista', 'mapa'] as const).map((vista) => (
                <Button
                  key={vista}
                  variant={mapView.vista === vista ? 'default' : 'outline'}
                  aria-pressed={mapView.vista === vista}
                  onClick={() => mapView.onVistaChange(vista)}
                >
                  {es.properties.map.view[vista === 'lista' ? 'list' : 'map']}
                </Button>
              ))}
            </div>
          ) : null}
          <Button variant="outline" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <SlidersHorizontalIcon aria-hidden="true" />
            {t.filters}
          </Button>
        </div>
      </div>
      {isMobile ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>{t.filters}</SheetTitle>
              <SheetDescription>{t.filtersHelp}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-4">{panel}</div>
          </SheetContent>
        </Sheet>
      ) : open ? (
        <div className="rounded-xl border p-4">{panel}</div>
      ) : null}
      {body()}
      {query.isSuccess ? (
        <CursorPagination
          canGoBack={fromNextPage && historyCanGoBack}
          showFirst={filters.cursor !== undefined}
          nextCursor={query.data.nextCursor}
          disabled={query.isPlaceholderData}
          onPrevious={() => router.history.back()}
          onFirst={() => onChange(withFilterChange(filters, {}))}
          onNext={(cursor) => onChange({ ...filters, cursor }, { fromNextPage: true })}
        />
      ) : null}
    </div>
  );
}
