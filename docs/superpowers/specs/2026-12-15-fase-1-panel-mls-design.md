# Fase 1: panel del MLS completo (admin y compliance) — Diseño

Estado: **borrador para aprobación**. Nada de esto está implementado.
Fuente: `docs/plan-front-mvp.md` (fase 1), `docs/cobertura-front.md` y `docs/backend/openapi.json`.
Rama prevista: `feat/front-fase-1-panel-mls`.

## 1. Intención

El personal del MLS hoy solo aprueba, devuelve o rechaza solicitudes de inmobiliarias. Esta fase le da el resto de su trabajo diario:

- suspender y reactivar inmobiliarias activas;
- ver de un vistazo el estado de la red (métricas);
- atender la cola de moderación (reportes de inmuebles y posibles duplicados);
- suspender una ficha o levantar la suspensión.

`admin` decide. `compliance` ve todo y no ve ninguna acción (solo lectura).

## 2. Metas, no metas y anti-metas

**Metas**
- Cuatro entregas: acciones de agencia, métricas en el Inicio, ruta de moderación, suspensión de ficha.
- Cada pantalla con carga, vacío, error y sin permiso; filtros y cursor en la URL; textos en `lib/i18n/es.ts`; fechas y números con `me.config.locale`.
- Tests de permisos (rol sin permiso ve `ForbiddenState` o no ve acciones) y `a11y.test.tsx` por módulo.

**No metas (a «Pendientes detectados»)**
- `POST /v1/moderation/duplicates` (marcar duplicado a mano), `POST /v1/properties/{id}/reports` (botón «Reportar») y `GET /v1/property-reports/sent`. Decidido: fuera de la fase 1.
- Gráfico de solicitudes por semana (`agentRequestsByWeek`).
- Cualquier cambio en módulos de otras fases (inmuebles, equipo del broker, onboarding).

**Anti-metas** (fallaría aunque «funcione")
- Comparar roles. Todo sale de `can()`/`assertCan()` con el catálogo.
- Ocultar en el cliente datos que lleguen en la respuesta.
- Mostrar un botón de acción a `compliance`.
- Inventar tipos a mano: todo sale del código generado vía `lib/api`.
- Duplicar tres veces el patrón de motivo, confirmación, 429 y foco.

## 3. Lo que ya existe (verificado en el código)

- `/agencias` y `/agencias/$agencyId` con `assertCan(agency.list, network)`; revisión con `ReviewDialog` (ligado a agencias).
- **La sección de miembros ya está** en `/agencias/$agencyId` (`MembersSection`, visible con `member.read`). **No se construye de nuevo.** La fase solo comprueba que compliance la ve en solo lectura y que la pantalla de suspendida se comporta bien.
- Estados de agencia en el contrato: `pending`, `changes_requested`, `active`, `rejected`, `suspended`, `terminated`. `AgencyStatusBadge` ya maneja `suspended`.
- `/inmuebles` y `/inmuebles/$propertyId` (lectura) con `allowedActions`.
- `DataTable`, `EmptyState`, `ErrorState`, `ForbiddenState`, `PageHeader`, `Section`, `StatusBadge`; menú con `visibleNavigation()`.
- `catalog.ts` ya trae `moderation.read/decide`, `agency.suspend/reactivate` y `property.moderate`.

## 4. Contrato que se usa

| Operación | Cuerpo | Respuesta |
|---|---|---|
| `POST /v1/agencies/{id}/suspend` | `{ reason }` (1–2000) | 204 |
| `POST /v1/agencies/{id}/reactivate` | sin cuerpo | 204 |
| `GET /v1/moderation/metrics` | — | `propertiesByStatus` (7 estados), `activeAgencies`, `reports {open, resolved, dismissed}`, `pendingDuplicates`, `agentRequestsByWeek` |
| `GET /v1/moderation/queue?kind=&state=&limit=&cursor=` | — | `{ items, nextCursor }`; ítem: `kind` (`report`/`duplicate`), `id`, `propertyIds[]`, `reason`, `message`, `status`, `createdAt`, `createdByUserId` |
| `POST /v1/moderation/reports/{id}/resolve` y `/dismiss` | `{ note }` (1–2000) | 204 |
| `POST /v1/moderation/duplicates/{id}/confirm` y `/dismiss` | `{ note }` (1–2000) | 204 |
| `POST /v1/properties/{id}/mls-suspension` | `{ reason }` (1–500) | 204 |
| `DELETE /v1/properties/{id}/mls-suspension` | — | 204 |

Límites que condicionan el diseño: la cola **no trae datos del inmueble** (solo ids), y el contrato no tiene `allowedActions` para agencias ni para la cola.

## 5. Aproximaciones consideradas

Las decisiones se tomaron una a una; se resumen con la alternativa descartada.

| Tema | Elegido | Descartado y por qué |
|---|---|---|
| Cómo decide quien modera | **Cola + panel lateral con la ficha** (en duplicados, las dos fichas lado a lado) | Cola sola: sin dirección ni estado. Enlace a `/inmuebles/$id`: se pierde el contexto y la suspensión queda lejos |
| Nota en resolver/descartar/confirmar | **Nota obligatoria en todas** (diálogo) | Nota prellenada: auditoría con notas vacías de significado |
| Confirmación al suspender | **Agencia: motivo + escribir el nombre comercial. Ficha: solo motivo** | Confirmación simple (muy fácil suspender una agencia entera); escribir nombre en ambas (frena la moderación diaria) |
| Reutilizar `ReviewDialog` | **Extraer un diálogo base compartido** | Ampliarlo: ataría la cola a las agencias o forzaría copiar el patrón |
| Miembros | **Sección bajo la ficha** (ya existe) | Pestañas: parámetro de URL extra para pocos datos |
| Métricas | **Tarjetas con cifras** | Gráfico semanal: añade gráfico y a11y sin cambiar decisiones |
| Operaciones sin fase | **Fuera de la fase 1** | Incluir «marcar duplicado»: amplía el alcance |

## 6. Diseño

### 6.1 Diálogo base compartido (refactor)

`components/shared/ActionDialog` (nombre a decidir en el plan), extraído de `ReviewDialog`. Responsabilidades:
- texto libre obligatorio con límite (motivo o nota) y contador de ayuda;
- confirmación opcional escribiendo un nombre (con la normalización de `matchesName`);
- cuenta atrás por 429 (`useCountdown`), bloqueo mientras envía, devolución del foco al abridor;
- aviso de 2FA opcional y mensaje de error por `ApiError`;
- la mutación, los textos y el manejo de un conflicto concreto los aporta quien lo usa.

`ReviewDialog` pasa a usarlo **sin cambiar su comportamiento**: sus tests actuales deben pasar sin modificarse. Es el único cambio sobre código existente de otra fase y se justifica por el uso repetido.

### 6.2 Acciones de agencia en `/agencias/$agencyId`

- Nuevas acciones `suspend` y `reactivate` junto a las de revisión, en el mismo detalle.
- `suspend`: motivo (1–2000) y escribir el nombre comercial. Visible con `can(agency.suspend, network)` y estado `active`.
- `reactivate`: confirmación simple, sin motivo (el contrato no lo pide). Visible con `can(agency.reactivate, network)` y estado `suspended`.
- Reglas de visibilidad en `review-rules.ts` (permiso **y** estado, solo UX; el servidor decide y su error se muestra).
- Tras el éxito se invalida el caché de agencias y el detalle se actualiza en el sitio (no vuelve a la lista).
- Un hook propio (`useLifecycleAgency`), sin ampliar `useReviewAgency`, con la fachada `lib/api`.
- Errores esperados: 409 `agency_not_suspendable` / `agency_not_suspended` (están en el contrato), 403 por código, 429 con cuenta atrás.

### 6.3 Métricas en el Inicio

- Tarjetas: inmuebles por estado (los 7), inmobiliarias activas, reportes abiertos, duplicados pendientes.
- Visible con `can(moderation.read)`. Quien no lo tiene no ve el panel ni dispara la consulta (el Inicio actual para brokers y agentes no cambia).
- Reportes abiertos y duplicados pendientes enlazan a la cola con el filtro correspondiente en la URL.
- Estados de carga, error y vacío (todo en cero); cifras con `me.config.locale`.
- `HomePage` se integra sin romper su contenido actual.

### 6.4 Ruta de moderación

- Ruta `/moderacion`, `assertCan(moderation.read)` en `beforeLoad`; ítem de menú vía `visibleNavigation()`.
- `DataTable` con columnas: tipo (reporte/duplicado), motivo, mensaje (recortado), estado, fecha. Filtros `kind` y `state` en la URL (`state` por defecto: `pending`); paginación por cursor con «Cargar más», igual que agencias e inmuebles: el cursor no va en la URL (al recargar se vuelve a la primera página). Decidido así para mantener un solo patrón en el repo.
- Al elegir una fila se abre el **panel lateral** (Sheet) con:
  - las fichas de los `propertyIds` (una para reporte; dos lado a lado para duplicado), cargadas con la consulta de detalle existente (`useProperty`), mostrando solo lo que devuelve el servidor;
  - el motivo, el mensaje y quién lo creó (`createdByUserId` tal como llega: la cola no trae el nombre);
  - las acciones, solo con `moderation.decide`: reporte → **Resolver** / **Descartar**; duplicado → **Confirmar** / **Descartar**. Cada una abre el diálogo base con nota obligatoria (1–2000).
  - **Suspender ficha** / **Levantar suspensión** (ver 6.5).
- Acciones solo sobre ítems abiertos/pendientes; los cerrados se ven en solo lectura.
- Tras decidir: se invalida la cola y las métricas, y el panel avanza o se cierra.
- `compliance` ve la cola y el panel completo, sin ningún botón de acción.
- Responsive: en móvil el panel ocupa el ancho completo y las dos fichas de un duplicado se apilan.

### 6.5 Suspender y levantar la suspensión de una ficha

- Acciones dentro del panel de la cola.
- **Si se muestran** lo decide `allowedActions.moderate` de la ficha (verificado en el esquema generado), no `can(property.moderate)`.
- **Cuál se muestra** lo decide `mlsSuspension` (`{ since, reason } | null`): sin ella, suspender; con ella, levantar. No se usa `status === 'suspended'`, que también cubre la pausa de la inmobiliaria.
- Suspender: diálogo base con motivo (1–500), sin escribir nombre. Levantar: confirmación simple.
- Tras el éxito se invalida el detalle de la ficha y la cola.
- La suspensión por el MLS es distinta de «pausar» (`property/{id}/suspend`, fase 6): no se mezclan.

### 6.6 Permisos y catálogo

- No hay permisos nuevos que agregar: `moderation.read`, `moderation.decide`, `agency.suspend`, `agency.reactivate` y `property.moderate` ya están en `catalog.ts` y en `permissions.json`.
- **Supuesto sin confirmar (†):** que las rutas de moderación usan `moderation.read/decide` y `mls-suspension` usa `property.moderate`. El contrato no declara permisos. Se confirma con el backend antes de proteger cada ruta; si difiere, se corrige la guarda, no el catálogo.
- `compliance` tiene `moderation.read`, `agency.list`, `member.read`, y no `moderation.decide`, `agency.suspend/reactivate` ni `property.moderate` (a verificar contra el `ROLE_MAP` real; el test de permisos usa fixtures de sesión, no roles).
- La suspensión de agencia exige 2FA por el backend (permiso sensible); se maneja con el 403 `two_factor_required` ya existente.

### 6.7 Tests

- Unitarios: reglas de visibilidad (permiso × estado), validación de motivo y nota, mapeo de errores, clientes de API nuevos.
- Diálogo base: foco, 429, confirmación por nombre; **los tests actuales de `ReviewDialog` sin cambios**.
- Pantallas: carga, vacío, error y sin permiso en moderación y métricas.
- Permisos: sesión sin `moderation.read` ve `ForbiddenState` en `/moderacion`; sin `moderation.decide` no hay botones; sin `agency.suspend` no se ofrece suspender.
- `a11y.test.tsx` para el módulo de moderación y las tarjetas de métricas.
- Mocks de red solo en `src/test/`.

### 6.8 Textos

`es.ts`: secciones `moderation` (cola, filtros, estados, acciones, diálogos, errores) y `metrics` (tarjetas), y las claves de `suspend`/`reactivate` en `agencies.review`. Códigos de error nuevos con mensaje en español por `ApiError`.

## 7. Qué queda al constructor

- Nombre y ubicación exactos del diálogo base y del panel lateral.
- Si `suspend`/`reactivate` amplían `useReviewAgency` o son hooks propios.
- Cómo se cargan las fichas del panel (consulta de detalle vs. lista filtrada por ids) según lo que ya ofrece `useProperty`.
- Orden de entrega sugerido: (1) diálogo base y su refactor, (2) acciones de agencia, (3) métricas, (4) cola, (5) suspensión de ficha, (6) tests y a11y.

## 8. Riesgos y pendientes por confirmar con el backend

1. Mapa ruta → permiso de moderación y de `mls-suspension` (†).
2. ~~Códigos de error 409~~ **Cerrado:** el contrato define `agency_not_suspendable`, `agency_not_suspended`, `report_already_closed`, `duplicate_already_decided`, `invalid_moderation_note`, `property_mls_suspended`, `invalid_status_transition`.
3. ~~Estado de suspensión en la ficha~~ **Cerrado:** `mlsSuspension` y `allowedActions.moderate`.
4. Cola sin datos de inmueble: cada fila abierta cuesta una o dos consultas de ficha; aceptable para uso interno. Si resulta lento, se pide al backend un resumen en el ítem.
5. Revisar que `AgencyStatus` `terminated` no ofrezca acciones.

## 9. Pendientes detectados (fuera de la fase)

- Botón «Reportar» en la ficha y bandeja «Reportes enviados» (`POST /v1/properties/{id}/reports`, `GET /v1/property-reports/sent`).
- Marcar duplicado a mano (`POST /v1/moderation/duplicates`).
- Gráfico de solicitudes por semana (`agentRequestsByWeek`).
- CLAUDE.md pide «paginación en la URL con cursor», pero ninguna pantalla del repo pone el cursor en la URL (todas usan «Cargar más»). Hay que decidir una sola regla para todas las pantallas y alinear CLAUDE.md o el código.
- El generador (`@hey-api/openapi-ts`) descarta `nullable` en los enums. En esta fase se corrigió `reason` de la cola en la fachada `lib/api/schemas.ts`; hay que revisar los demás enums `nullable` del contrato.
- `PropertyDetailScreen.tsx` y `properties/format-money.ts` formatean con `'es-CO'` fijo, en contra de la regla de usar `me.config.locale`. No se tocaron por estar fuera de la fase.
- Menores de la revisión final, sin corregir: el foco se pierde tras decidir un caso (la fila desaparece); «Abrir la ficha completa» se muestra aunque la sesión no tenga `property.read`; si falla una recarga en segundo plano, la ficha del panel y las métricas muestran el dato anterior sin avisar; «inmobiliarias activas» puede tardar hasta 30 s en reflejar una suspensión; `duplicate_open_report` no tiene mensaje propio; `ErrorState` muestra el `title` del servidor, que puede no venir en español.
- Backend: la cola solo trae `createdByUserId`; para mostrar quién reportó haría falta el nombre en el ítem.
- El plan `docs/plan-front-mvp.md` está desactualizado respecto del código (casillas sin marcar; la sección de miembros del detalle de agencia ya existe) y no tiene la sección «Fuera del alcance por ahora».

## 10. Cómo probarlo a mano

- **admin:** suspender una agencia activa (escribir el nombre), ver su estado y reactivarla; ver las métricas; abrir la cola, abrir un reporte y resolverlo con nota; confirmar un duplicado; suspender y levantar una ficha.
- **compliance:** ver las métricas, la cola, el panel y los miembros, sin ningún botón de acción.
- **broker, agent y read_only:** no ven «Moderación» en el menú; `/moderacion` muestra «sin permiso»; el Inicio no muestra métricas.
