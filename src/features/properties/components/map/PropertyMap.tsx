import 'maplibre-gl/dist/maplibre-gl.css';
import { Link } from '@tanstack/react-router';
import { useMemo, useRef, useState } from 'react';
import {
  Layer,
  Map,
  Marker,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
  type ViewStateChangeEvent,
} from 'react-map-gl/maplibre';
import { useFormatNumber } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { formatMinorAmount } from '../../format-money';
import { classifyLocations, parseNear, type Bbox, type NearPoint } from '../../geo';
import { ApproximateGroupPanel } from './ApproximateGroupPanel';
import { initialView } from './initial-view';
import type { PropertyMapProps } from './map-props';
import {
  APPROXIMATE_RADIUS_M,
  circlePolygon,
  MAP_COLORS,
  MAP_STYLE_URL,
  metersToPixelsExpression,
} from './map-style';
import { MapToolbar } from './MapToolbar';
import { NearPointControl } from './NearPointControl';

const m = es.properties.map;

function boundsOf(map: MapRef): Bbox {
  const b = map.getBounds();
  return { minLon: b.getWest(), minLat: b.getSouth(), maxLon: b.getEast(), maxLat: b.getNorth() };
}

/** Mapa de la página actual: exactos como marcadores agrupados, aproximados como círculos. */
export default function PropertyMap({
  items,
  filters,
  highlightedId,
  onHighlight,
  onSearchArea,
  onSearchNear,
  onClearArea,
}: PropertyMapProps) {
  const { locale } = useMe().config;
  const formatNumber = useFormatNumber();
  const mapRef = useRef<MapRef>(null);
  const [moved, setMoved] = useState(false);
  const [bounds, setBounds] = useState<Bbox | null>(null);
  const [group, setGroup] = useState<string[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<NearPoint | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  // Sin WebGL o con el estilo caído no hay mapa: la frontera de `LazyPropertyMap` lo recoge.
  if (failure !== null) throw failure;

  const classified = useMemo(() => classifyLocations(items), [items]);
  const view = useMemo(() => initialView(filters, classified), [filters, classified]);
  const byId = useMemo(() => new globalThis.Map(items.map((item) => [item.id, item])), [items]);
  const selected = highlightedId ? byId.get(highlightedId) : undefined;
  const near = parseNear(filters.near);
  const hasZone = filters.bbox !== undefined || filters.near !== undefined;

  const approximate = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: classified.approximate.map((g) => ({
        type: 'Feature' as const,
        properties: { lat: g.lat, count: g.ids.length, ids: JSON.stringify(g.ids) },
        geometry: { type: 'Point' as const, coordinates: [g.lon, g.lat] },
      })),
    }),
    [classified],
  );

  const initialViewState = useMemo(() => {
    if ('world' in view) return { longitude: 0, latitude: 20, zoom: 1 };
    if ('bounds' in view) {
      const { minLon, minLat, maxLon, maxLat } = view.bounds;
      return {
        bounds: [minLon, minLat, maxLon, maxLat] as [number, number, number, number],
        fitBoundsOptions: { padding: 48, maxZoom: 16 },
      };
    }
    const dLat = view.radiusM / 111_320;
    const dLon = view.radiusM / (111_320 * Math.cos((view.center.lat * Math.PI) / 180));
    return {
      bounds: [
        view.center.lon - dLon,
        view.center.lat - dLat,
        view.center.lon + dLon,
        view.center.lat + dLat,
      ] as [number, number, number, number],
      fitBoundsOptions: { padding: 48, maxZoom: 16 },
    };
  }, [view]);

  const onMoveEnd = (event: ViewStateChangeEvent) => {
    const map = mapRef.current;
    if (!map) return;
    setBounds(boundsOf(map));
    // Solo un gesto del usuario pide buscar de nuevo; el encuadre inicial no.
    if (event.originalEvent) setMoved(true);
  };

  const onClick = (event: MapLayerMouseEvent) => {
    if (picking) {
      setPicked({ lat: event.lngLat.lat, lon: event.lngLat.lng });
      return;
    }
    const feature = event.features?.[0];
    const map = mapRef.current;
    if (!feature || !map) {
      onHighlight(null);
      return;
    }
    const layer = feature.layer.id;
    if (layer === 'exact-clusters') {
      const source = map.getSource('exact') as unknown as {
        getClusterExpansionZoom: (id: number) => Promise<number>;
      };
      const center = (feature.geometry as { coordinates: [number, number] }).coordinates;
      void source.getClusterExpansionZoom(Number(feature.properties?.cluster_id)).then((zoom) => {
        map.easeTo({ center, zoom });
      });
    } else if (layer === 'exact-points') {
      setGroup(null);
      onHighlight(String(feature.properties?.id));
    } else if (layer === 'approximate-circles') {
      onHighlight(null);
      setGroup(JSON.parse(String(feature.properties?.ids)) as string[]);
    }
  };

  const groupItems = group?.flatMap((id) => byId.get(id) ?? []) ?? [];
  const price = selected?.prices[0];

  return (
    <section
      role="region"
      aria-label={m.region}
      className="relative h-full min-h-72 w-full overflow-hidden rounded-xl border"
    >
      <Map
        ref={mapRef}
        mapStyle={MAP_STYLE_URL}
        initialViewState={initialViewState}
        interactiveLayerIds={['exact-clusters', 'exact-points', 'approximate-circles']}
        onMoveEnd={onMoveEnd}
        onLoad={() => mapRef.current && setBounds(boundsOf(mapRef.current))}
        onClick={onClick}
        cursor={picking ? 'crosshair' : undefined}
        onError={(event) => {
          // Un error de una tesela suelta no tumba el mapa; uno sin mapa o sin estilo, sí.
          const map = mapRef.current;
          if (!map || !map.getMap().isStyleLoaded()) setFailure(event.error ?? new Error('map'));
        }}
        style={{ width: '100%', height: '100%' }}
      >
        <NavigationControl position="bottom-right" showCompass={false} />
        {near ? (
          <Source
            id="near-zone"
            type="geojson"
            data={circlePolygon(near.lat, near.lon, filters.radiusM ?? 0)}
          >
            <Layer
              id="near-zone-fill"
              type="fill"
              paint={{ 'fill-color': MAP_COLORS.zone, 'fill-opacity': 0.12 }}
            />
            <Layer
              id="near-zone-line"
              type="line"
              paint={{ 'line-color': MAP_COLORS.zone, 'line-width': 2 }}
            />
          </Source>
        ) : null}
        <Source id="approximate" type="geojson" data={approximate}>
          <Layer
            id="approximate-circles"
            type="circle"
            paint={{
              'circle-radius': metersToPixelsExpression(APPROXIMATE_RADIUS_M) as never,
              'circle-color': MAP_COLORS.approximate,
              'circle-opacity': 0.25,
              'circle-stroke-color': MAP_COLORS.approximate,
              'circle-stroke-width': 1.5,
            }}
          />
          <Layer
            id="approximate-counts"
            type="symbol"
            filter={['>', ['get', 'count'], 1]}
            layout={{ 'text-field': ['get', 'count'], 'text-size': 12 }}
            paint={{ 'text-color': MAP_COLORS.approximate }}
          />
        </Source>
        <Source
          id="exact"
          type="geojson"
          data={classified.exact as never}
          cluster
          clusterRadius={50}
          clusterMaxZoom={14}
        >
          <Layer
            id="exact-clusters"
            type="circle"
            filter={['has', 'point_count']}
            paint={{
              'circle-color': MAP_COLORS.exact,
              'circle-radius': ['step', ['get', 'point_count'], 16, 10, 20, 50, 26],
              'circle-stroke-color': MAP_COLORS.exactStroke,
              'circle-stroke-width': 2,
            }}
          />
          <Layer
            id="exact-cluster-counts"
            type="symbol"
            filter={['has', 'point_count']}
            layout={{ 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12 }}
            paint={{ 'text-color': '#ffffff' }}
          />
          <Layer
            id="exact-points"
            type="circle"
            filter={['!', ['has', 'point_count']]}
            paint={{
              'circle-color': MAP_COLORS.exact,
              'circle-radius': 8,
              'circle-stroke-color': MAP_COLORS.exactStroke,
              'circle-stroke-width': 2,
            }}
          />
          <Layer
            id="exact-highlight"
            type="circle"
            filter={[
              'all',
              ['!', ['has', 'point_count']],
              ['==', ['get', 'id'], highlightedId ?? ''],
            ]}
            paint={{
              'circle-color': MAP_COLORS.highlight,
              'circle-radius': 11,
              'circle-stroke-color': MAP_COLORS.exactStroke,
              'circle-stroke-width': 3,
            }}
          />
        </Source>
        {picking && picked ? (
          <Marker longitude={picked.lon} latitude={picked.lat}>
            <span
              aria-hidden="true"
              className="block size-4 rounded-full border-2 border-white shadow"
              style={{ background: MAP_COLORS.zone }}
            />
          </Marker>
        ) : null}
        {selected?.location && selected.addressVisibility === 'exact' ? (
          <Popup
            longitude={selected.location.longitude}
            latitude={selected.location.latitude}
            offset={14}
            closeButton={false}
            onClose={() => onHighlight(null)}
          >
            <div className="flex flex-col gap-0.5 text-sm text-neutral-900">
              <span className="font-medium">{selected.uniqueIdentifier}</span>
              <span>
                {es.properties.types[selected.propertyType as keyof typeof es.properties.types] ??
                  selected.propertyType}
              </span>
              {price ? (
                <span>{formatMinorAmount(price.amountMinor, price.currency, locale)}</span>
              ) : null}
              {selected.bedrooms !== null ? (
                <span>{es.properties.search.bedrooms(formatNumber(selected.bedrooms))}</span>
              ) : null}
              <Link
                to="/inmuebles/$propertyId"
                params={{ propertyId: selected.id }}
                className="font-medium underline"
              >
                {m.viewProperty}
              </Link>
            </div>
          </Popup>
        ) : null}
      </Map>
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2">
        <div className="pointer-events-auto flex items-start justify-between gap-2">
          <div className="flex flex-col items-start gap-2">
            <MapToolbar
              moved={moved}
              bounds={bounds}
              hasZone={hasZone}
              hiddenCount={classified.hiddenCount}
              onSearchArea={(bbox) => {
                setMoved(false);
                onSearchArea(bbox);
              }}
              onClearArea={onClearArea}
            />
            <NearPointControl
              active={picking}
              point={picked}
              onActiveChange={(active) => {
                setPicking(active);
                if (!active) setPicked(null);
              }}
              onSearchNear={(near, radiusM) => {
                setPicking(false);
                setPicked(null);
                onSearchNear(near, radiusM);
              }}
            />
          </div>
          {group ? (
            <ApproximateGroupPanel items={groupItems} onClose={() => setGroup(null)} />
          ) : null}
        </div>
        <div className="flex flex-col items-start gap-1">
          {'world' in view ? (
            <p
              role="status"
              className="type-data bg-background pointer-events-auto rounded px-2 py-1"
            >
              {m.emptyWorld}
            </p>
          ) : null}
          {classified.approximate.length > 0 ? (
            <p className="type-data bg-background flex items-center gap-1.5 rounded px-2 py-1">
              <span
                aria-hidden="true"
                className="inline-block size-3 rounded-full border"
                style={{
                  borderColor: MAP_COLORS.approximate,
                  background: `${MAP_COLORS.approximate}40`,
                }}
              />
              {m.approximateLegend}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
