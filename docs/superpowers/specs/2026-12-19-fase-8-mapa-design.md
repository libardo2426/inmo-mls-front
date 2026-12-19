# Fase 8: búsqueda con mapa — diseño

Rama: `feat/front-fase-8-mapa` (desde `master`, en el worktree `../inmo-mls-front-fase-8`). Criterios: `docs/plan-front-mvp.md`, fase 8.

## Intención

Que quien busca inmuebles en la red pueda ubicarlos en un mapa y acotar la búsqueda a una zona (área visible o radio alrededor de un punto), sin perder el listado como forma principal y accesible de consultar, y sin cargar el mapa a quien no lo usa.

## Alcance

Entra:
- Selector «Lista | Mapa» en `/inmuebles`; vista de mapa junto al listado con agrupación de marcadores.
- Búsqueda por área visible (`bbox`) con botón «Buscar en esta zona» y por radio (`near` + `radiusM`).
- `vista`, `bbox`, `near` y `radiusM` en la URL junto con los filtros de la fase 4.
- Carga diferida de MapLibre; tests unitarios, de pantalla y `a11y.test.tsx`.

No entra (anti-objetivos):
- Mostrar todos los inmuebles del área: el mapa muestra la página actual (máx. 100).
- Búsqueda automática al mover el mapa.
- Inventar posiciones (spiderfy) o mostrar un punto aproximado como exacto.
- Mapa en «Mis inmuebles», geocodificación de direcciones, integración `maps` del backend.

## Contrato

`GET /v1/properties` acepta `bbox=minLon,minLat,maxLon,maxLat` (minLon < maxLon, minLat < maxLat, sin cruzar el antimeridiano) o `near=lat,lon` con `radiusM` (1–50 000, van juntos). `bbox` y `near` son excluyentes (422). Página máx. 100 con cursor.

Cada ítem trae `addressVisibility` y `location` (nullable): `exact` → punto real; `approximate` → centro de una celda fija de 500 m (varios inmuebles pueden compartir punto); `hidden` → `null`. El backend filtra por ese punto público: el mapa no revela ubicaciones (R-03 resuelto en el listado).

## Decisiones (del usuario)

1. **Qué muestra el mapa:** los inmuebles de la página actual del listado (hasta 100). Si hay `nextCursor`, aviso «Se muestran los de esta página: acerca el mapa o usa Siguiente».
2. **Librería:** MapLibre GL JS (BSD-3) con teselas de OpenFreeMap (gratis, sin clave). Cambiar a MapTiler es cambiar la URL del estilo.
3. **Mover el mapa:** aparece «Buscar en esta zona»; al pulsarlo se escribe `bbox`, se borra `cursor` (y `near`/`radiusM`) y se recarga. Nada se busca solo.
4. **Distribución:** `vista=lista|mapa` en la URL, `lista` por defecto. Escritorio (`lg`): lista en una columna a la izquierda y mapa fijo a la derecha. Móvil: el mapa ocupa la pantalla con botón «Ver lista». Tarjeta con hover/foco ↔ marcador resaltado; clic en marcador → resalta y desplaza la tarjeta. MapLibre solo se descarga con `vista=mapa`.
5. **Ubicación aproximada u oculta:** exactos como marcador; aproximados como círculo translúcido de ~250 m de radio con leyenda «Ubicación aproximada»; los que comparten celda forman un grupo con número que al pulsarse lista los inmuebles en un panel. Ocultos no se dibujan; aviso «N inmuebles de esta página no tienen ubicación pública» (siguen en la lista).
6. **Integración:** `react-map-gl` (MIT, `react-map-gl/maplibre`) dentro de un `PropertyMap` cargado con `React.lazy`. Lógica pura en módulos aparte con tests.

## Decisiones mías (revisar)

- **Cerca de un punto:** botón «Buscar cerca de un punto»; el siguiente clic en el mapa fija el centro y aparece un selector de radio (500 m, 1, 2, 5, 10 km; por defecto 1 km). Alternativa por teclado: «Usar mi ubicación» (geolocalización del navegador; si se niega, mensaje). El radio se dibuja como círculo. Activar `near` borra `bbox` y viceversa; un botón «Quitar zona» borra ambos.
- **URL:** `bbox` como `minLon,minLat,maxLon,maxLat` y `near` como `lat,lon`, redondeados a 5 decimales (~1 m) para URLs estables. Se validan en `parsePropertyFilters` con las mismas reglas del backend; `near` sin `radiusM` (o al revés) se descarta. `vista` vive en el esquema de la ruta, no en `PropertyFilters`, y no llega a la API.
- **Encuadre inicial:** si la URL trae `bbox`, el mapa encuadra esa caja; si trae `near`, el círculo; si no, encuadra los puntos de la página. Sin puntos, vista mundial con el aviso «Mueve el mapa a tu zona y pulsa Buscar en esta zona». `me.config` no trae un encuadre del país (solo moneda, zona horaria, locale, unidad de área) y no se fija un país en el código: se pide al backend `config.mapDefaultBounds` (Pendientes).
- **Agrupación:** fuente GeoJSON con `cluster: true` (radio 50 px, `clusterMaxZoom` 14) para los exactos; los aproximados se agrupan en el cliente por punto idéntico (no por cercanía), porque comparten coordenadas exactas.
- **Popup del marcador:** referencia, tipo, precio y enlace a la ficha (mismo formato que `PropertyCard`).
- **Fallo del mapa:** sin WebGL o si el estilo no carga, `ErrorState` dentro del panel del mapa con «Ver lista»; el listado sigue funcionando. Atribución de OpenFreeMap/OpenStreetMap visible (requisito de licencia).
- **Peso:** se mide con `vite build`; el chunk del mapa debe salir separado y el chunk inicial no debe crecer más de 5 KB gzip.
- **CSP:** el proyecto no define CSP hoy; se anota en Pendientes que, cuando exista, debe permitir `tiles.openfreemap.org` (`connect-src`, `img-src`, `worker-src blob:`).

## Accesibilidad

El listado es la alternativa principal: todo resultado del mapa está en la lista, en el mismo orden. El contenedor del mapa tiene `role="region"` y nombre accesible; los controles propios (Buscar en esta zona, Cerca de un punto, Usar mi ubicación, radio, Quitar zona, Ver lista) son botones de shadcn alcanzables por teclado. Al cambiar los resultados se anuncia el número en una región `aria-live="polite"`. El mapa no atrapa el foco.

## Piezas

- `src/features/properties/geo.ts` (+ test): `formatBbox`, `parseBbox`, `formatNear`, `parseNear`, `toFeatureCollections(items)` → `{ exact, approximate, hiddenCount }`, `groupByPoint`.
- `model.ts`: `bbox`, `near`, `radiusM` en `PropertyFilters` y en `parsePropertyFilters`; `properties-api.ts` los envía.
- `components/map/PropertyMap.tsx` (lazy), `MapToolbar.tsx`, `NearPointControl.tsx`, `ApproximateGroupPanel.tsx`, `map-style.ts` (URL del estilo y atribución).
- `screens/PropertiesListScreen.tsx`: selector de vista, distribución dividida y resaltado compartido. `routes/_protegido/inmuebles/index.tsx`: `vista` en el esquema.
- `lib/i18n/es.ts`: `es.properties.map`.
- Dependencias: `maplibre-gl`, `react-map-gl`.
- `docs/plan-front-mvp.md`: fase 8 y «Pendientes detectados en la fase 8».

## Tests

- Unitarios: formato y parseo de `bbox`/`near` (redondeo, rangos, min ≥ max, valores no numéricos), exclusión `bbox`/`near`, `near` sin `radiusM`, clasificación exacto/aproximado/oculto, agrupación por punto idéntico.
- API: `bbox`, `near`, `radiusM` llegan a la query; `vista` no.
- Pantalla (mapa sustituido por un doble en jsdom): `vista=mapa` monta el mapa diferido; «Buscar en esta zona» escribe `bbox` y borra `cursor`/`near`; cerca de un punto escribe `near`+`radiusM` y borra `bbox`; «Quitar zona»; aviso de ocultos con el número correcto; aviso de más resultados con `nextCursor`; error del mapa muestra `ErrorState` y la lista sigue; `vista=lista` no importa el módulo del mapa.
- Permisos: la ruta sigue protegida por `property.read` (network); sin permiso, `ForbiddenState`.
- `a11y.test.tsx`: vista mapa (con el doble) y controles sin violaciones de jest-axe.
- Manual: móvil y escritorio, teclado, VoiceOver/NVDA sobre la lista con la vista mapa.

## Pendientes previstos

- Endpoint de puntos o agrupación en servidor (`/v1/properties/map?bbox=…`) para mostrar todo el área.
- Mapa en «Mis inmuebles».
- CSP con los dominios de teselas.
- `config.mapDefaultBounds` (encuadre inicial del país) en `/v1/me`.

## Lo que queda al constructor

Estilos de marcadores y círculos (con los tokens del sistema visual), textos exactos, iconos, y la animación del desplazamiento a la tarjeta.
