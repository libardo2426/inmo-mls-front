# Fase 4: inmuebles en lectura (búsqueda, Mis inmuebles y ficha)

Fecha: 2026-12-16. Estado: **aprobado el 2026-12-16**. Rama: `feat/front-fase-4-inmuebles`.

## Intención

La base del MLS: que un agente encuentre un inmueble de la red, entienda en cinco segundos qué es, cuánto vale y cuánto se gana, y que la inmobiliaria vea su cartera, incluida la pasada.

## Objetivos y no objetivos

- Sí: búsqueda con filtros, Mis inmuebles (Vigentes e Histórico), ficha completa, descarga de documentos, reportar fichas de otras inmobiliarias.
- No: mapa, `bbox`, `near` y `radiusM` (fase 8); crear o editar (5); ciclo de vida y encargos editables (6); solicitudes (7).
- Anti-objetivos: tapar en el cliente datos que llegan; comparar roles; datos falsos.

## Restricciones

- Las de `CLAUDE.md`.
- **No se despliega a producción hasta que el backend cierre R-03** (dirección y coordenadas exactas en la ficha). Pedido enviado a la sesión `backend` el 2026-12-16.
- **Tampoco se despliega sin una respuesta del backend sobre `memberNotes` y `visitInstructions`** en encargos de otras inmobiliarias. La ficha muestra todo lo que llega, y el test actual que los ocultaba en el cliente se reemplaza porque contradice `CLAUDE.md`.
- `agent`, `assistant` y `read_only` no tienen `agency.list`: nada de esta fase puede depender de `GET /v1/agencies` para funcionar.

## Enfoques

1. **Ampliar `features/properties` (elegido, decisión del builder).** Listado, ficha, rutas, esquemas y tests ya existen; se rehacen las pantallas sobre esa base.
2. Feature nueva y borrar la actual. Más limpia sobre el papel, pero reescribe API, esquemas y tests que sirven.
3. Parchar las pantallas actuales con lo mínimo. Más rápida, pero tarjetas y pestañas cambian casi toda la UI y quedarían dos pantallas enormes.

## Rutas

| Ruta | Pantalla | Guarda | Search params |
|---|---|---|---|
| `/inmuebles` | Búsqueda | `assertCan('property.read', 'network')` | `q`, `type`, `status`, `operation`, `territory`, `agency`, `priceMin/Max`, `builtAreaMin/Max`, `landAreaMin/Max`, `bedroomsMin/Max`, `bathroomsMin/Max`, `sort`, `cursor` |
| `/mis-inmuebles` | Mis inmuebles | igual; sin inmobiliaria en la sesión (p. ej. personal del MLS) redirige a `/inmuebles`; en el menú solo con membresía de inmobiliaria | los mismos sin `agency`; `tab` llega con la pestaña Histórico |
| `/inmuebles/$propertyId` | Ficha | igual | `tab` (`details`, `history`, `documents`), `from=mine` si se llegó desde Mis inmuebles, y los filtros de origen para volver |

## Pantallas

**Búsqueda** (decidido: tarjetas con foto)
- Tarjeta: portada o marcador sin foto, precios, tipo, municipio, habitaciones, baños, área y estado. 3 columnas en escritorio, 1 en móvil.
- Buscador y orden visibles; el resto de filtros en un panel (`Sheet` en móvil).
- Precio y orden por precio se habilitan solo con una operación elegida (lo exige el backend).
- El precio se escribe en pesos (unidades mayores) y se envía al backend en centavos (`amountMinor`).
- Paginación Anterior/Siguiente con `cursor` en la URL. Cambiar un filtro borra el cursor.
- El filtro por inmobiliaria solo aparece con `can('agency.list')`.

**Mis inmuebles** (decidido: con histórico)
- Pestaña Vigentes: `agencyId = me.membership.agencyId`.
- Pestaña Histórico: se implementa cuando el backend entregue el filtro y se sincronice el contrato. Hasta entonces la pestaña no se muestra.

**Ficha** (decidido: lo importante arriba, resto en pestañas)
- Arriba: galería a la izquierda; a la derecha estado, precios por operación, comisión ofrecida, inmobiliaria editora y acciones. En móvil se apila.
- Pestaña Detalles: atributos y características con las etiquetas de `property-types/:code/definitions` (si falla, se muestran los códigos), descripción, ubicación, planos, enlaces de video o recorrido, encargos, cierre y suspensión cuando lleguen.
- Pestaña Historial: línea de tiempo de precio, comisión, estado y editora. Los nombres de inmobiliaria salen de los que trae la ficha (editora, encargos, cierre); si no está ahí y la sesión tiene `agency.list`, del directorio de inmobiliarias; si no, texto neutro.
- Pestaña Documentos: solo los que llegan. Descargar llama a `GET /v1/documents/:id/download` en el clic (la URL caduca, no se cachea).
- Acciones de `allowedActions` en `true`: deshabilitadas con "Disponible próximamente".
- Cada campo ausente o nulo simplemente no se pinta, incluida la dirección cuando el backend empiece a recortarla.

**Reportar ficha** (decidido: solo fichas de otras, y bloqueado en backend)
- Visible con `can('property_report.create')` y sin ningún encargo `mine && active`. Si el backend llega a exponer `allowedActions.report`, se usa eso.
- Diálogo: motivo (4 valores), mensaje obligatorio (1 a 2000) y, si es duplicado, id del inmueble relacionado opcional.
- Errores por `ApiError`, incluidos `duplicate_open_report`, 429 y el futuro `own_property_report`.

## Componentes

- Nuevos: `PropertyCard`, `PropertyResults`, `PropertyFiltersPanel`, `CursorPagination`, `PropertyGallery`, `PropertySummaryPanel`, `PropertyDetailsTab`, `PropertyTimeline`, `PropertyDocumentsTab`, `ReportPropertyDialog`.
- shadcn: agregar `select` (reemplaza los `<select>` nativos); reutilizar `tabs`, `sheet`, `dialog`, `card`, `badge` y los estados comunes. Evaluar `ReviewDialog`/`ActionDialog` como base del reporte.
- El selector de municipio existe en onboarding y una feature no puede importar de otra: se mueve lo compartido a `lib/territory`, sin cambiar su comportamiento.

## Hooks de TanStack Query

`useProperties` (pasa a una página por cursor), `useProperty`, `usePropertyTypes`, `usePropertyDefinitions`, `useDownloadDocument` (mutación), `useReportProperty` (mutación).

## Permisos

Sin cambios en `catalog.ts`: `property.read`, `property_report.create` y `agency.list` ya existen. Ítem nuevo en `navigation.ts`: Mis inmuebles.

## Tests

- Unitarios: parseo de search params (valores inválidos, rangos, reset del cursor), línea de tiempo, comisión (% y fija), regla de visibilidad de Reportar.
- Pantallas: carga, vacío, error, 403 e inmueble inexistente.
- Permisos: sin `property.read` se ve `ForbiddenState`; `read_only` no ve Reportar; ficha propia no muestra Reportar; sin `agency.list` no hay filtro por inmobiliaria.
- Descarga: éxito y 403/404.
- `a11y.test.tsx` del módulo: búsqueda, Mis inmuebles, ficha por pestaña y diálogo de reporte.
- Revisión manual en móvil y escritorio.

## Orden de trabajo

1. Enviar al backend `docs/fase-4-pedido-backend-mis-inmuebles.md` (histórico y bloqueo de reporte propio).
2. Filtros en la URL y capa de API.
3. Búsqueda con tarjetas.
4. Mis inmuebles, pestaña Vigentes.
5. Ficha: resumen y galería; después Detalles, Historial y Documentos.
6. Reportar ficha.
7. a11y, responsive, lint, typecheck y tests.
8. Cuando responda el backend: sincronizar contrato, ajustar dirección nullable, conectar Histórico.

## Pendientes detectados

- `memberNotes` llega también en encargos de otras inmobiliarias (en revisión por el backend).
- El historial trae `agencyId` sin nombre: los roles sin `agency.list` no pueden resolver inmobiliarias que ya no figuran en la ficha. Convendría que el backend envíe el nombre.
- `pnpm-lock.yaml` tiene cambios sin commitear anteriores a esta fase; no se toca.
