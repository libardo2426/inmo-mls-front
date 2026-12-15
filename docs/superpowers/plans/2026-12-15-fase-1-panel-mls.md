# Fase 1 — Panel del MLS completo · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que admin y compliance del MLS suspendan y reactiven inmobiliarias, vean métricas en el Inicio, atiendan la cola de moderación y suspendan o levanten la suspensión de una ficha (compliance solo lee).

**Architecture:** Primero se extrae un diálogo base compartido de `ReviewDialog` (refactor sin cambio de comportamiento). Sobre él se añaden `suspend`/`reactivate` al detalle de agencia y una feature nueva `src/features/moderation/` (api → hooks → pantallas) con el panel de métricas, la ruta `/moderacion` y un panel lateral con las fichas. Los tipos salen del código generado vía `lib/api/schemas.ts`.

**Tech Stack:** React 19, TypeScript strict, TanStack Router/Query (rutas por archivo), Zod, shadcn/ui, Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-12-15-fase-1-panel-mls-design.md`

## Global Constraints

- Permisos por `assertCan()` en `beforeLoad`, `visibleNavigation()` en el menú y `can()` en acciones; **nunca por rol**. Sin permisos nuevos en el catálogo.
- Tipos y Zod solo desde `@/lib/api/schemas` (fachada del código generado). Prohibido escribir a mano un tipo que el contrato ya tiene.
- Mostrar solo lo que devuelve el servidor; no ocultar datos de la respuesta en el cliente.
- Textos en `src/lib/i18n/es.ts`; fechas con `useFormatDate()` (usa `me.config.locale`); nunca `'es-CO'` fijo en código nuevo.
- Pantallas con carga, vacío, error y sin permiso (`ForbiddenState`). Errores por `ApiError.code`, nunca por título.
- Nota de moderación: **obligatoria**, 1–2000 caracteres. Motivo de suspender agencia: 1–2000. Motivo de suspender ficha: 1–500. Reactivar agencia: sin motivo.
- Suspender agencia exige escribir el nombre comercial (`matchesName`); suspender ficha, no.
- Cola: filtros `kind` (`report`|`duplicate`) y `state` (`pending`|`closed`) en la URL; `state` por defecto `pending`; paginación por cursor con «Cargar más» (patrón de `useAgencies`).
- Mocks de red solo en `src/test/` y dentro de los tests (MSW); sin datos falsos en código de producción.
- No tocar módulos de otras fases salvo el refactor de `ReviewDialog`. Lo detectado va a «Pendientes detectados» del spec.
- Rama `feat/front-fase-1-panel-mls` desde `master`. TDD. Sin push ni merge sin aprobación.
- Al terminar: `pnpm lint`, `pnpm typecheck`, `pnpm test`.

## Hallazgos que cierran riesgos del spec

- La ficha trae `mlsSuspension: { since, reason } | null` y `allowedActions.moderate: boolean`. **Si se muestran los botones lo decide `allowedActions.moderate`** (regla de CLAUDE.md: `allowedActions` antes que `can()`); **cuál se muestra (suspender o levantar) lo decide la presencia de `mlsSuspension`** (cierra el riesgo 3).
- El contrato ya define los códigos de error: `agency_not_suspendable`, `agency_not_suspended`, `report_not_found`, `duplicate_not_found`, `report_already_closed`, `duplicate_already_decided`, `duplicate_open_report`, `invalid_moderation_note`, `property_mls_suspended`, `invalid_status_transition`, `property_not_found` (cierra el riesgo 2).
- Sigue pendiente de confirmar con el backend el mapa ruta → permiso (†): se asume `moderation.read`, `moderation.decide`, `property.moderate`.
- `MembersSection` ya existe en `/agencias/$agencyId`: no se construye.

## Review Focus

- Dos personas deciden el mismo reporte: la segunda recibe 409 `report_already_closed`/`duplicate_already_decided`; el diálogo se cierra, avisa y la cola se recarga.
- Cola con un `propertyId` ya inexistente (`property_not_found`): el panel muestra ese inmueble como no disponible y las acciones de decisión siguen disponibles.
- Un duplicado trae dos ids y uno falla: el otro se ve y no rompe el panel.
- `nextCursor` presente con la última página vacía: «Cargar más» no queda activo sin fin.
- Métricas con todo en cero o con un estado de inmueble desconocido: cifras en 0, sin romper ni mostrar `undefined`.
- Agencia en `rejected`, `terminated`, `pending` o `changes_requested`: no ofrece suspender ni reactivar.
- Nota o motivo de solo espacios: botón deshabilitado; con más del máximo, deshabilitado.
- 429 al decidir: el botón queda bloqueado con la cuenta atrás y se recupera.
- Sesión sin `moderation.decide` abre el panel: ve las fichas y ningún botón de acción.
- Ficha con `allowedActions.moderate: false` para una sesión que sí tiene `property.moderate`: no muestra «Suspender ficha» (manda el servidor).
- Mensaje de reporte muy largo: en la tabla se recorta sin romper el ancho; en el panel se ve completo.

---

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/components/shared/ActionDialog.tsx` (nuevo) | Diálogo base: texto obligatorio con límite, confirmación por nombre opcional, 429, foco |
| `src/features/agencies/components/ReviewDialog.tsx` (modifica) | Usa `ActionDialog`; mismo comportamiento |
| `src/features/agencies/components/LifecycleDialog.tsx` (nuevo) | Diálogo de suspender/reactivar agencia |
| `src/features/agencies/review-rules.ts` (modifica) | `LifecycleAction`, `lifecycleActionsFor` |
| `src/features/agencies/api/agencies-api.ts` (modifica) | `suspend`, `reactivate` |
| `src/features/agencies/hooks/useLifecycleAgency.ts` (nuevo) | Mutación de suspender/reactivar |
| `src/features/agencies/screens/AgencyDetailScreen.tsx` (modifica) | Botones y diálogo de ciclo de vida |
| `src/lib/api/schemas.ts` (modifica) | Esquemas y tipos de moderación |
| `src/features/moderation/api/{moderation-api,keys}.ts` (nuevo) | Cliente HTTP y claves de caché |
| `src/features/moderation/hooks/*` (nuevo) | Consultas y mutaciones |
| `src/features/moderation/model.ts` (nuevo) | Filtros de la URL, reglas de visibilidad |
| `src/features/moderation/messages.ts` (nuevo) | Errores en español por `code` |
| `src/features/moderation/components/MetricsPanel.tsx` (nuevo) | Tarjetas del Inicio |
| `src/features/moderation/screens/ModerationScreen.tsx` (nuevo) | Cola |
| `src/features/moderation/components/ModerationDetailSheet.tsx` (nuevo) | Panel lateral |
| `src/features/moderation/components/{PropertySummary,DecisionDialog,SuspensionDialog}.tsx` (nuevo) | Ficha resumida y diálogos |
| `src/routes/_protegido/moderacion.tsx` (nuevo) | Ruta con `assertCan` |
| `src/config/navigation.ts` (+ test), `src/features/auth/screens/HomePage.tsx`, `src/lib/i18n/es.ts` (modifican) | Menú, Inicio, textos |
| `src/test/fixtures.ts` (modifica) | Fixtures de cola y métricas |

---

### Task 1: Diálogo base `ActionDialog` y refactor de `ReviewDialog`

**Files:**
- Create: `src/components/shared/ActionDialog.tsx`, `src/components/shared/ActionDialog.test.tsx`, `src/lib/text/matches-name.ts`
- Modify: `src/features/agencies/components/ReviewDialog.tsx`, `src/features/agencies/review-rules.ts` (mueve `matchesName` a `src/lib/text/matches-name.ts` y lo **re-exporta** para que `review-rules.test.ts` siga sin cambios; un componente de `components/shared` no puede importar de `features/`)
- Test (sin modificar): `src/features/agencies/components/ReviewDialog.test.tsx`, `src/features/agencies/a11y.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export type ActionDialogProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    submitLabel: string;
    cancelLabel: string;
    destructive?: boolean;
    notice?: string;                       // p. ej. aviso de 2FA
    text?: { label: string; help: string; max: number }; // si falta, no hay campo (confirmación simple)
    confirmName?: { label: string; expected: string };   // exige escribir el nombre
    isPending: boolean;
    error: unknown;                        // error de la mutación (ApiError, NetworkError…)
    errorText: (error: unknown, waitingSeconds: number) => string | null; // null = no mostrar (lo maneja quien llama)
    onSubmit: (text: string) => void;      // text ya recortado; '' si no hay campo
  };
  export function ActionDialog(props: ActionDialogProps): JSX.Element;
  ```
- Consumes: `useCountdown()` (`src/hooks/useCountdown.ts`), `matchesName(typed: string, expected: string): boolean` (`src/lib/text/matches-name.ts`), `ApiError.retryAfterSeconds`.

- [ ] **Step 1: Write the failing tests** en `ActionDialog.test.tsx` (render directo, sin la app): `no envía con texto vacío o solo espacios`, `no envía con más de max caracteres`, `con confirmName deshabilita hasta escribir el nombre sin importar mayúsculas ni acentos`, `sin campo de texto el botón queda habilitado`, `onSubmit recibe el texto recortado`, `con error 429 y retryAfterSeconds=5 muestra la cuenta atrás y deshabilita el envío`, `con isPending no se cierra al pulsar Escape ni Cancelar`, `al cerrar devuelve el foco al elemento que lo abrió`, `muestra errorText cuando devuelve texto y nada cuando devuelve null`.
- [ ] **Step 2: Run** `pnpm vitest run src/components/shared/ActionDialog.test.tsx` — Expected: FAIL (módulo no existe).
- [ ] **Step 3: Implement `ActionDialog`** moviendo la lógica de `ReviewDialog.tsx` (foco guardado en `useState`, `useCountdown`, `canSubmit`, `onCloseAutoFocus`). El efecto que inicia la cuenta atrás reacciona a `error` (si es `ApiError` 429 con `retryAfterSeconds`). Usa solo componentes de `components/ui` (Dialog, Textarea, Input, Label, Alert, Button). Ids de campos únicos con `useId()`.
- [ ] **Step 4: Run** el mismo comando — Expected: PASS.
- [ ] **Step 5: Refactor `ReviewDialog`** para renderizar `ActionDialog` (`text` si `action !== 'approve'`; `confirmName` si `action === 'reject'`; `notice = text.twoFactorNotice`; `errorText` devuelve `null` si es `agency_not_reviewable`). Conserva `onDone`, `onConflict` y la invalidación de `useReviewAgency`. No cambiar sus props ni textos.
- [ ] **Step 6: Run** `pnpm vitest run src/features/agencies` — Expected: PASS **sin editar** `ReviewDialog.test.tsx` ni `a11y.test.tsx`.
- [ ] **Step 7: Commit**
  ```bash
  git add src/components/shared/ActionDialog.tsx src/components/shared/ActionDialog.test.tsx src/features/agencies/components/ReviewDialog.tsx
  git commit -m "refactor(ui): extrae ActionDialog de ReviewDialog"
  ```

---

### Task 2: Suspender y reactivar agencia — capa de datos y reglas

**Files:**
- Modify: `src/features/agencies/api/agencies-api.ts`, `src/features/agencies/review-rules.ts`, `src/features/agencies/messages.ts`, `src/lib/i18n/es.ts`
- Create: `src/features/agencies/hooks/useLifecycleAgency.ts`
- Test: `src/features/agencies/api/agencies-api.test.ts`, `src/features/agencies/review-rules.test.ts` (existe o se crea), `src/features/agencies/messages.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // agencies-api.ts
  AgenciesApi.suspend(id: string, reason: string): Promise<void>   // POST /agencies/{id}/suspend {reason}
  AgenciesApi.reactivate(id: string): Promise<void>                // POST /agencies/{id}/reactivate sin cuerpo
  // review-rules.ts
  export type LifecycleAction = 'suspend' | 'reactivate';
  export function lifecycleActionsFor(me: MeResponse, agency: Pick<AgencyApplication,'status'>): Record<LifecycleAction, boolean>;
  // useLifecycleAgency.ts
  export const LIFECYCLE_MUTATION_KEY: readonly ['agencies','lifecycle'];
  export type LifecycleInput = { id: string; action: LifecycleAction; reason?: string };
  export function useLifecycleAgency(): UseMutationResult<void, unknown, LifecycleInput>;
  ```
- `lifecycleActionsFor`: `suspend` = `status === 'active'` y `can(me,'agency.suspend','network')`; `reactivate` = `status === 'suspended'` y `can(me,'agency.reactivate','network')`.

- [ ] **Step 1: Write the failing tests:** (a) API: `suspend` envía `POST /v1/agencies/{id}/suspend` con `{reason}`; `reactivate` envía POST sin cuerpo; ambas resuelven con 204. (b) Reglas: tabla estado × permiso — `active`+`agency.suspend` → suspend true; `suspended`+`agency.reactivate` → reactivate true; `pending`, `changes_requested`, `rejected`, `terminated` → ambas false; sin permiso → false; compliance (solo `agency.list`) → false. (c) Mensajes: `agency_not_suspendable`, `agency_not_suspended` dan texto en español propio.
- [ ] **Step 2: Run** `pnpm vitest run src/features/agencies/api src/features/agencies/review-rules.test.ts src/features/agencies/messages.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** los métodos en `createAgenciesApi` reutilizando el helper `review` (acción `suspend` con cuerpo, `reactivate` sin), `lifecycleActionsFor`, el hook (mutación que al `onSuccess` y ante `agency_not_suspendable`/`agency_not_suspended` invalida `agencyKeys.all`) y las entradas de `BY_CODE`. Textos nuevos en `es.agencies.lifecycle` (títulos, descripciones, etiquetas, confirmación por nombre, avisos de éxito, errores).
- [ ] **Step 4: Run** los mismos tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat(agencias): API y reglas de suspender y reactivar`.

---

### Task 3: Suspender y reactivar en `/agencias/$agencyId`

**Files:**
- Create: `src/features/agencies/components/LifecycleDialog.tsx`
- Modify: `src/features/agencies/screens/AgencyDetailScreen.tsx`
- Test: `src/features/agencies/screens/AgencyDetailScreen.test.tsx`, `src/features/agencies/a11y.test.tsx` (añade casos, no cambia los existentes)

**Interfaces:**
- Consumes: `ActionDialog` (T1), `useLifecycleAgency`, `lifecycleActionsFor` (T2).
- Produces: `LifecycleDialog({ action: LifecycleAction; agency: AgencyApplication; open: boolean; onOpenChange(open: boolean): void; onDone(action: LifecycleAction): void; onConflict?(): void })`.

- [ ] **Step 1: Write the failing tests** en `AgencyDetailScreen.test.tsx` (con `meWithPermissions`, como los existentes):
  - `admin ve «Suspender» con la agencia activa y no ve «Reactivar»`; `con la agencia suspendida ve «Reactivar»`; `compliance (agency.list y member.read) no ve ninguno de los dos`; `con estado pending o rejected no ve ninguno`.
  - `suspender exige motivo y escribir el nombre comercial, envía POST /suspend con {reason} y refresca la ficha a «Suspendida» sin salir de la página`.
  - `reactivar pide confirmación sin campo de texto y envía POST /reactivate sin cuerpo`.
  - `409 agency_not_suspendable cierra el diálogo, muestra el aviso y recarga`.
  - `403 two_factor_required` muestra el mensaje existente de 2FA.
  - `con la agencia suspendida la sección de miembros sigue visible y no ofrece «Terminar»` (comportamiento actual de `canTerminateMember` con `agencyStatus`; el spec §3 pide comprobarlo).
- [ ] **Step 2: Run** `pnpm vitest run src/features/agencies/screens/AgencyDetailScreen.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `LifecycleDialog` sobre `ActionDialog` (suspender: `text` con max 2000, `confirmName` con el `tradeName`, `notice` de 2FA, `destructive`; reactivar: sin `text`). En `AgencyDetailScreen` añade los botones de `lifecycleActionsFor(me, agency)` junto a los de revisión, deshabilitados si hay una mutación de `LIFECYCLE_MUTATION_KEY` o `REVIEW_MUTATION_KEY` en curso; al terminar muestra un aviso de éxito (`role="status"`) y se queda en la página. Reubicar el `useIsMutating` para cubrir ambas claves.
- [ ] **Step 4: Add a11y cases:** el diálogo de suspender se alcanza con teclado, tiene nombre accesible, y el foco vuelve al botón que lo abrió.
- [ ] **Step 5: Run** `pnpm vitest run src/features/agencies` — Expected: PASS (existentes incluidos).
- [ ] **Step 6: Commit** `feat(agencias): suspender y reactivar desde el detalle`.

---

### Task 4: Cliente, esquemas y hooks de moderación

**Files:**
- Modify: `src/lib/api/schemas.ts`, `src/test/fixtures.ts`
- Create: `src/features/moderation/api/moderation-api.ts`, `src/features/moderation/api/keys.ts`, `src/features/moderation/model.ts`, `src/features/moderation/messages.ts`, `src/features/moderation/hooks/{useModerationApi,useModerationMetrics,useModerationQueue,useDecideModeration,useMlsSuspension}.ts`
- Test: `src/features/moderation/api/moderation-api.test.ts`, `src/features/moderation/model.test.ts`, `src/features/moderation/messages.test.ts`, `src/lib/api/schemas.test.ts` (añade)

**Interfaces:**
- Produces (schemas.ts): `moderationQueuePageSchema = zModerationQueuePageResponse`, `moderationMetricsSchema = zModerationMetricsResponse`; tipos `ModerationQueuePage`, `ModerationItem = ModerationQueuePage['items'][number]`, `ModerationMetrics`.
- Produces (model.ts):
  ```ts
  export type ModerationFilters = { kind: 'report' | 'duplicate' | 'all'; state: 'pending' | 'closed' };
  export function parseModerationFilters(search: Record<string, unknown>): ModerationFilters; // inválido → {kind:'all', state:'pending'}
  export type Decision = 'resolve' | 'dismiss' | 'confirm';
  export function decisionsFor(item: Pick<ModerationItem,'kind'|'status'>, me: MeResponse): Decision[];
  // report abierto → ['resolve','dismiss'] ; duplicate pending → ['confirm','dismiss']; cerrado o sin moderation.decide → []
  export function suspensionActionFor(
    property: Pick<PropertyDetail, 'mlsSuspension' | 'allowedActions'>,
  ): 'suspend' | 'lift' | null;
  // null si !allowedActions.moderate; con mlsSuspension → 'lift'; sin → 'suspend'. No usa can(): manda el servidor.
  ```
- Produces (moderation-api.ts): `ModerationApi = { queue(input:{kind?,state?,limit?,cursor?,signal?}): Promise<ModerationQueuePage>; metrics(signal?): Promise<ModerationMetrics>; decide(kind:'report'|'duplicate', id:string, decision:Decision, note:string): Promise<void>; suspendProperty(id:string, reason:string): Promise<void>; liftSuspension(id:string): Promise<void> }`.
  Rutas: `/moderation/queue`, `/moderation/metrics`, `/moderation/reports/{id}/resolve|dismiss`, `/moderation/duplicates/{id}/confirm|dismiss` (cuerpo `{note}`), `POST|DELETE /properties/{id}/mls-suspension` (`{reason}`).
- Produces (keys): `moderationKeys = { all, queue(filters), metrics }`.
- Produces (hooks): `useModerationMetrics()`, `useModerationQueue(filters)` (infinite, `PAGE_SIZE = 50`, omite `kind` si `all`), `useDecideModeration()` y `useMlsSuspension()` (mutaciones; al terminar invalidan `moderationKeys.all` y `propertyKeys.detail(id)` importado de `@/features/properties/api/keys`; ante `report_already_closed`/`duplicate_already_decided` invalidan igual).
- Produces (messages): `moderationErrorMessage(error: unknown): string` por `code`: `report_already_closed`, `duplicate_already_decided`, `report_not_found`, `duplicate_not_found`, `invalid_moderation_note`, `property_not_found`, `property_mls_suspended`, `invalid_status_transition`, más red, 429 y genérico.

- [ ] **Step 1: Write the failing tests:** API (cada ruta, método y cuerpo; `kind=all` no envía `kind`; el esquema rechaza un ítem sin `id`); `parseModerationFilters` (`?kind=raro` → `all`, `?state=raro` → `pending`, ausentes → defaults); `decisionsFor` (tabla tipo × estado × permiso, incluido compliance → `[]`) y `suspensionActionFor` (tabla `allowedActions.moderate` × `mlsSuspension`; con `moderate: false` → `null` aunque la sesión tenga `property.moderate`); mensajes por código.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation src/lib/api` — Expected: FAIL.
- [ ] **Step 3: Implement** todo lo anterior; añade a `fixtures.ts`: `moderationItemFixture(overrides)`, `moderationQueueFixture(items)`, `moderationMetricsFixture(overrides)` con valores válidos contra el esquema generado.
- [ ] **Step 4: Run** los mismos tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat(moderacion): cliente, esquemas, reglas y hooks`.

---

### Task 5: Panel de métricas en el Inicio

**Files:**
- Create: `src/features/moderation/components/MetricsPanel.tsx`, `src/features/moderation/components/MetricsPanel.test.tsx`, `src/lib/format/useFormatNumber.ts`, `src/lib/format/useFormatNumber.test.tsx`
- Modify: `src/features/auth/screens/HomePage.tsx`, `src/lib/format/index.ts`, `src/lib/i18n/es.ts`
- Test: `src/features/auth/screens/HomePage.test.tsx` (existe o se crea con `mountApp('/')`)

**Interfaces:**
- Consumes: `useModerationMetrics` (T4), `Can`/`can()` de `@/lib/permissions`.
- Produces: `MetricsPanel()` sin props; tarjetas: inmuebles por estado (7), inmobiliarias activas, reportes abiertos, duplicados pendientes. «Reportes abiertos» enlaza a `/moderacion?kind=report&state=pending`; «Duplicados pendientes» a `/moderacion?kind=duplicate&state=pending`. Cifras con `useFormatNumber(): (value: number) => string` (nuevo, en `@/lib/format`, igual que `useFormatDate`: `Intl.NumberFormat(me.config.locale)`; no existe hoy). Test: con locale `es-CO`, `12345` → `12.345`; con `en-US` → `12,345`.

- [ ] **Step 1: Write the failing tests:** `con moderation.read el Inicio muestra las tarjetas con las cifras del servidor`; `sin moderation.read no muestra el panel y no llama a /moderation/metrics` (handler MSW que falla el test si se invoca); `todo en cero muestra 0, no vacío`; `error 500 muestra ErrorState con reintentar`; `403 muestra ForbiddenState dentro del panel y el resto del Inicio sigue visible`; `un estado de inmueble desconocido no rompe`; enlaces a la cola con los parámetros correctos.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/components/MetricsPanel.test.tsx src/features/auth/screens` — Expected: FAIL.
- [ ] **Step 3: Implement** `MetricsPanel` con `Card` y esqueletos de carga; en `HomePage` renderízalo solo si `can(me, 'moderation.read')` (el contenido actual del Inicio no cambia). Textos en `es.moderation.metrics`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(moderacion): métricas en el Inicio del MLS`.

---

### Task 6: Ruta `/moderacion`, menú y cola

**Files:**
- Create: `src/routes/_protegido/moderacion.tsx`, `src/features/moderation/screens/ModerationScreen.tsx`, `src/features/moderation/screens/ModerationScreen.test.tsx`
- Modify: `src/config/navigation.ts`, `src/config/navigation.test.ts`, `src/lib/i18n/es.ts`, `src/routeTree.gen.ts` (regenerado)

**Interfaces:**
- Consumes: `useModerationQueue`, `parseModerationFilters`, `ModerationFilters` (T4); `DataTable`, `Tabs`/`NativeSelect` de shadcn ya usados en agencias.
- Produces: `ModerationScreen({ filters: ModerationFilters })`; navegación nueva `{ to: '/moderacion', label: es.nav.moderation, icon: ShieldAlert, permission: 'moderation.read', minScope: 'network' }`. Al activar una fila se guarda el ítem seleccionado en estado local (el panel lo implementa T7: aquí se deja un `selected` y un `onSelect`).

- [ ] **Step 1: Write the failing tests:** `sin moderation.read /moderacion muestra ForbiddenState` (patrón de `forbidden-route.test.tsx`); `el menú muestra «Moderación» solo con moderation.read` (en `navigation.test.ts`); `lista reportes y duplicados con tipo, motivo, mensaje, estado y fecha en el locale de la sesión`; `un mensaje largo se recorta en la celda (clase de truncado con el texto completo en title) y no rompe la tabla`; `por defecto pide state=pending`; `cambiar el filtro de tipo o estado actualiza la URL y vuelve a pedir`; `?kind=raro se normaliza`; `«Cargar más» pide con el cursor y agrega filas`; `vacío, carga y error con reintentar`; `ítems cerrados se muestran en el filtro «Cerradas»`.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/screens src/config` — Expected: FAIL.
- [ ] **Step 3: Implement** la ruta (`validateSearch` con `parseModerationFilters`, `beforeLoad: assertCan(context.me, 'moderation.read', 'network')`, y normalizar otra vez en el componente como `inmuebles/index.tsx`), la pantalla (primera columna con un `button` accesible por fila que abre la selección; `onRowActivate` para el ratón), el ítem de menú y los textos `es.moderation.list`.
- [ ] **Step 4: Regenerate route tree:** `pnpm exec vite build` (el plugin de TanStack Router regenera `src/routeTree.gen.ts`); verifica con `git diff --stat src/routeTree.gen.ts` que solo añade `/moderacion`.
- [ ] **Step 5: Run** `pnpm vitest run src/features/moderation src/config src/app` y `pnpm typecheck` — Expected: PASS.
- [ ] **Step 6: Commit** `feat(moderacion): ruta, menú y cola con filtros en la URL`.

---

### Task 7: Panel lateral con las fichas (solo lectura)

**Files:**
- Create: `src/features/moderation/components/ModerationDetailSheet.tsx`, `src/features/moderation/components/PropertySummary.tsx`, y sus tests `*.test.tsx`
- Modify: `src/features/moderation/screens/ModerationScreen.tsx`, `src/lib/i18n/es.ts`

**Interfaces:**
- Consumes: `useProperty(id)` de `@/features/properties/hooks/useProperty` (lectura), `PropertyStatusBadge`, `useTerritoryName`, `useFormatDate`, `Sheet` (patrón de `MemberDetailSheet`: foco al cerrar).
- Produces:
  ```ts
  ModerationDetailSheet({ item: ModerationItem; onClose(): void }): JSX.Element
  PropertySummary({ propertyId: string }): JSX.Element // identificador, tipo, estado, dirección, territorio, editora, mlsSuspension (since y reason) y enlace a /inmuebles/$propertyId
  ```
  Encabezado del panel: tipo, motivo, mensaje, estado, fecha y `createdByUserId` tal como llega. Un reporte muestra 1 `PropertySummary`; un duplicado, 2 lado a lado (apiladas en móvil).

- [ ] **Step 1: Write the failing tests:** `abrir una fila de reporte muestra el motivo, el mensaje y la ficha del inmueble`; `un duplicado muestra las dos fichas`; `si una ficha da 404 property_not_found muestra «Inmueble no disponible» y la otra se ve`; `ficha con mlsSuspension muestra desde cuándo y el motivo`; `carga y error por ficha con reintentar`; `Escape cierra el panel y devuelve el foco a la fila`; `el panel tiene título accesible`.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/components` — Expected: FAIL.
- [ ] **Step 3: Implement** ambos componentes y conéctalos a `ModerationScreen` (estado `selected: ModerationItem | null`). Muestra solo lo que llega: no recortar ni ocultar campos de la ficha.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(moderacion): panel lateral con las fichas del caso`.

---

### Task 8: Decisiones sobre reportes y duplicados

**Files:**
- Create: `src/features/moderation/components/DecisionDialog.tsx`, `DecisionDialog.test.tsx`
- Modify: `src/features/moderation/components/ModerationDetailSheet.tsx`, `src/lib/i18n/es.ts`

**Interfaces:**
- Consumes: `ActionDialog` (T1), `decisionsFor`, `useDecideModeration`, `moderationErrorMessage` (T4).
- Produces: `DecisionDialog({ item: ModerationItem; decision: Decision; open: boolean; onOpenChange(open: boolean): void; onDone(): void })`; campo de nota obligatorio (`max: 2000`), sin confirmación por nombre; `destructive` falso. En el panel, los botones salen de `decisionsFor(item, me)`.

- [ ] **Step 1: Write the failing tests:**
  - `admin con moderation.decide ve «Resolver» y «Descartar» en un reporte abierto y «Confirmar» y «Descartar» en un duplicado pendiente`.
  - `compliance (moderation.read sin decide) abre el panel y no ve ningún botón de decisión`.
  - `ítems cerrados no ofrecen decisiones`.
  - `resolver pide nota obligatoria (vacía, solo espacios o > 2000 deshabilita), envía POST /moderation/reports/{id}/resolve con {note} y cierra el panel`.
  - `las otras tres decisiones llaman a su ruta`.
  - `tras decidir la cola y las métricas se vuelven a pedir`.
  - `409 report_already_closed: cierra el diálogo, avisa «Otra persona ya decidió este caso» y recarga la cola`.
  - `429 muestra la cuenta atrás`.
  - `422 invalid_moderation_note muestra el mensaje en español`.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/components/DecisionDialog.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** `DecisionDialog` y los botones en el panel (deshabilitados mientras haya una mutación de moderación en curso). Tras `onDone`, cierra el panel.
- [ ] **Step 4: Run** `pnpm vitest run src/features/moderation` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(moderacion): resolver, descartar y confirmar con nota`.

---

### Task 9: Suspender y levantar la suspensión de una ficha

**Files:**
- Create: `src/features/moderation/components/SuspensionDialog.tsx`, `SuspensionDialog.test.tsx`
- Modify: `src/features/moderation/components/PropertySummary.tsx`, `src/lib/i18n/es.ts`

**Interfaces:**
- Consumes: `ActionDialog`, `suspensionActionFor`, `useMlsSuspension` (T4); la ficha de `useProperty` (`mlsSuspension`).
- Produces: `SuspensionDialog({ propertyId: string; action: 'suspend'|'lift'; open: boolean; onOpenChange(open: boolean): void; onDone(): void })`. `suspend`: nota `reason` obligatoria, `max: 500`, sin confirmación por nombre; `lift`: confirmación simple. El botón vive en cada `PropertySummary` del panel.

- [ ] **Step 1: Write the failing tests:**
  - `con allowedActions.moderate=true ve «Suspender ficha» si no hay mlsSuspension y «Levantar suspensión» si la hay`.
  - `con allowedActions.moderate=false no ve ninguno, aunque la sesión tenga property.moderate` (caso de compliance y de cualquier rol al que el servidor no se lo permita).
  - `suspender exige motivo (1–500), envía POST /properties/{id}/mls-suspension con {reason} y la ficha pasa a mostrar la suspensión`.
  - `levantar envía DELETE sin cuerpo y la ficha deja de mostrarla`.
  - `en un duplicado cada ficha tiene su propio botón y suspender una no afecta a la otra`.
  - `409 invalid_status_transition y property_mls_suspended muestran su mensaje y recargan la ficha`.
  - `la suspensión por el MLS no se confunde con la pausa de la inmobiliaria: usa solo la ruta mls-suspension`.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/components/SuspensionDialog.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** el diálogo y el botón en `PropertySummary` (decide con `suspensionActionFor`); al terminar invalida `propertyKeys.detail(id)` y `moderationKeys.all` (ya lo hace `useMlsSuspension`).
- [ ] **Step 4: Run** `pnpm vitest run src/features/moderation` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(moderacion): suspender y levantar la suspensión de una ficha`.

---

### Task 10: Permisos y accesibilidad del módulo, y verificación final

**Files:**
- Create: `src/features/moderation/a11y.test.tsx`, `src/features/moderation/permissions.test.tsx`
- Modify: `docs/superpowers/specs/2026-12-15-fase-1-panel-mls-design.md` (§8 con los riesgos cerrados), `docs/plan-front-mvp.md` (marca la casilla de la fase 1 solo si se cumplen los criterios)

- [ ] **Step 1: Write the tests:**
  - `permissions.test.tsx` — matriz de sesiones con `meWithPermissions`: *admin* (`moderation.read`, `moderation.decide`, `property.moderate`, `agency.list`, `agency.suspend`, `agency.reactivate`, `member.read`), *compliance* (`moderation.read`, `agency.list`, `member.read`), *broker* (permisos de agencia, sin `moderation.*`). Las fichas de la cola se sirven con `allowedActions.moderate: true` para admin y `false` para compliance (así responde el servidor). Comprueba: broker en `/moderacion` ve `ForbiddenState` y el menú no lo muestra; compliance ve cola, panel y miembros, sin ningún botón de acción en cola, ficha ni detalle de agencia; broker y compliance en `/` — broker sin panel de métricas, compliance con él.
  - `a11y.test.tsx` — la pantalla `/moderacion` tiene un único `h1`, la tabla tiene nombre (`caption`), todo botón y enlace tiene nombre accesible, el panel lateral se abre y se cierra con teclado y devuelve el foco, los diálogos de decisión y suspensión tienen título y descripción, y las tarjetas de métricas tienen nombre accesible.
- [ ] **Step 2: Run** `pnpm vitest run src/features/moderation/permissions.test.tsx src/features/moderation/a11y.test.tsx` — Expected: PASS (si falla, corregir el componente, no el test).
- [ ] **Step 3: Verify the whole suite:** `pnpm lint && pnpm typecheck && pnpm test` — Expected: sin errores; todos los tests anteriores a la fase siguen en verde.
- [ ] **Step 4: Manual check** en móvil y escritorio (`pnpm dev`, `app.localtest.me`): cola con panel (en móvil el panel ocupa el ancho y las dos fichas de un duplicado se apilan), detalle de agencia con los nuevos botones, Inicio con métricas.
- [ ] **Step 5: Update docs:** añade al spec §9 lo detectado durante la implementación; marca la fase 1 en `docs/plan-front-mvp.md` solo si se cumplen todos los criterios de aceptación.
- [ ] **Step 6: Commit** `test(moderacion): permisos y accesibilidad; docs de la fase 1`.

---

## Autorrevisión

**Cobertura del spec:** §6.1 → T1; §6.2 → T2–T3; §6.3 → T5; §6.4 → T6–T8; §6.5 → T9; §6.6 (permisos) → T2, T4, T10; §6.7 (tests) → cada tarea + T10; §6.8 (textos) → cada tarea en `es.ts`; §9 (pendientes) ya está en el spec y no se implementa. La sección de miembros ya existía, así que no tiene tarea (solo se comprueba compliance en T10).

**Consistencia de tipos:** `LifecycleAction`/`lifecycleActionsFor` (T2) → T3; `Decision`, `decisionsFor`, `suspensionActionFor`, `ModerationFilters`, `ModerationItem` (T4) → T6–T9; `ActionDialogProps` (T1) → T3, T8, T9; `moderationKeys` (T4) → T8–T9. Mismos nombres en todas las tareas.

**Decisiones mías para revisar:**
- El estado de la fila seleccionada vive en estado local, no en la URL: no hay endpoint de detalle de un ítem de la cola, y recargar con el ítem en la URL no permitiría recuperarlo.
- ~~Decisión mía~~ **Decidido por el usuario:** paginación con «Cargar más» e infinite query, como en `AgenciesListScreen`; el cursor no va en la URL (spec §6.4 corregido).
- `suspend`/`reactivate` de agencia usan un hook y una clave de mutación nuevos en vez de ampliar `useReviewAgency`, para no tocar el flujo de revisión ya probado.
- «Quién lo creó» se muestra como `createdByUserId` crudo: la cola no trae el nombre y no hay endpoint para resolverlo. Va a pendientes del backend.
- Las suspensiones de ficha viven en la feature `moderation` (no en `properties`), para no modificar un módulo de otra fase; solo se importa de él `useProperty` y `propertyKeys`.
- `minScope: 'network'` en las guardas de moderación, igual que el resto del MLS; se ajusta si el backend confirma otro alcance.

**Pendientes detectados (fuera de la fase):** discrepancia entre CLAUDE.md (cursor en la URL) y el patrón del repo («Cargar más»); botón «Reportar» y «Reportes enviados»; marcar duplicado a mano; gráfico de solicitudes por semana; `docs/plan-front-mvp.md` desactualizado y sin sección «Fuera del alcance por ahora».
