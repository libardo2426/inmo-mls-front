# Fase 0 del plan MVP: cimientos (contrato, permisos y alcance) — Diseño

- **Fecha:** 2026-12-15
- **Estado:** borrador para aprobación
- **Fuente:** `docs/plan-front-mvp.md`, fase 0. (`docs/analisis-frontend.md` no existe todavía; este diseño no depende de él.)
- **Backend de referencia:** `innmo-mls` en `origin/main` @ `44e87fc` (2026-12-15).

Convención: **Decidido** = lo acordó el usuario. **Mi decisión** = la tomé yo; se puede cambiar al revisar.

---

## 1. Intención

Dejar el front alineado con el backend real antes de construir las fases 1–9 del plan: contrato y código generado al día, catálogo de permisos completo, una forma fiable de enterarse cuando el contrato se desfasa, el 403 `agency_not_active` manejado en un solo lugar, la deuda pequeña pagada y el roadmap reflejando que el front ahora sirve a **todos los roles** (no solo al personal del MLS).

**Por qué ahora:** cada fase siguiente consume endpoints y permisos que la copia actual del contrato (del 2026-10-31) no tiene. Construir sobre ella obligaría a escribir tipos a mano, lo que prohíbe `CLAUDE.md`.

## 2. Goals, non-goals, anti-goals

**Goals**
- `docs/backend/openapi.json` = contrato de `origin/main` del backend; código regenerado; lint, typecheck y tests en verde.
- `PERMISSIONS` = permisos de audiencia `user` del backend, verificado por test contra una fuente versionada.
- Un chequeo programado en CI que falla si la copia difiere del backend.
- Pantalla de estado de la inmobiliaria cuando el backend responde 403 `agency_not_active`.
- Fechas con `me.config.locale`, `PUBLIC_PATHS` derivado del router, exportaciones sin uso eliminadas.
- Spec del roadmap actualizada con el alcance y el orden de `docs/plan-front-mvp.md`.

**Non-goals**
- Pantallas para los endpoints nuevos (moderación, solicitudes, ciclo de vida…): son fases 1–9.
- Editar y reenviar la solicitud de la inmobiliaria desde la pantalla de estado: es la fase 2.
- Cambiar el backend. Lo que falte se anota en «Pendientes detectados».

**Anti-goals**
- Tipos o listas de permisos escritos a mano que dupliquen el contrato o el catálogo del backend sin un test que los ate.
- Decidir la pantalla de estado comparando roles.
- Un chequeo de CI que bloquee PRs del front cada vez que el backend hace merge.

## 3. Lo que cambia en el contrato (40 → 70 rutas, ninguna eliminada)

| Área | Cambio | Impacto en el front |
|---|---|---|
| `/me` (`MeResponse`) | `user.twoFactorChannel: 'app' \| 'email'` nuevo y **obligatorio** | Actualizar fixtures/MSW en `src/test/` y `src/lib/api/__fixtures__`; la validación Zod de `/me` fallaría sin él. |
| `/agencies` | Esquemas sin cambios; rutas nuevas `POST /v1/agencies/{id}/suspend` y `/reactivate` | Ninguno en esta fase (fase 1). |
| territory | `GET /v1/territory/units/{country}/{level}` acepta `codes` (opcional) | Ninguno; el selector actual sigue válido. |
| invitaciones | `AcceptedInvitationResponse.agencyId` ahora `nullable` | Revisar usos (hoy ninguno fuera del generado). |
| errores | `ProblemDetails.code` suma `agency_not_active` y otros | Lo usa §6. |
| `PropertyDetailResponse`, `TenantConfigBody`, `/v1/properties` | Cambiados | Sin consumidores en pantallas. |
| Nuevas | `agent-requests/*`, `moderation/*`, ciclo de vida de `properties/*`, `mandates/{id}/extend`, `property-reports`, `admin/tenants/summary`, `admin/tenants/{code}/staff*` | Solo tipos generados. |

## 4. Sincronización del contrato

**Mi decisión:** fuente = `origin/main` del repo del backend, leído con `git fetch` + `git show origin/main:<ruta>`. Así no depende del estado del checkout local (hoy 52 commits atrás y con cambios sin commitear).

Script `scripts/sync-contract.mjs` (Node, sin dependencias nuevas), con dos modos:

- `pnpm contract:sync` — copia de `origin/main`:
  - `apps/core-api/openapi.json` → `docs/backend/openapi.json`
  - la lista de permisos de audiencia `user` extraída de `libs/shared/permissions/src/lib/catalog.ts` → `docs/backend/permissions.json` (arreglo ordenado de nombres)
  - escribe `docs/backend/SOURCE` con el commit de origen; luego ejecuta `pnpm api:generate`.
- `pnpm contract:check` — hace lo mismo en memoria y sale con código ≠ 0 si algo difiere (sin escribir).
- Ruta del backend: variable `BACKEND_REPO` (por defecto `../innmo-mls`) y rama `BACKEND_REF` (por defecto `origin/main`).

**Mi decisión:** extraer los permisos del `catalog.ts` con una expresión regular sobre las entradas `'nombre': spec` y quedarse con las que no son `system`. Es frágil ante un cambio de formato, pero el script falla en voz alta si no encuentra ninguna entrada o si encuentra una audiencia desconocida.

## 5. Chequeo en CI

**Decidido:** chequeo programado con token.

- Workflow nuevo `.github/workflows/contract-drift.yml`: `schedule` diario + `workflow_dispatch`.
- Hace checkout del backend (`libardo2426/inmo-mls`, `main`) con un token fine-grained de **solo lectura de contenidos** guardado como secreto `BACKEND_READ_TOKEN`, y ejecuta `pnpm contract:check` con `BACKEND_REPO` apuntando a ese checkout y `BACKEND_REF=HEAD`.
- Si difiere, el job falla (GitHub avisa al dueño). No se abre PR automático. *Mi decisión: el aviso basta; la sincronización la hace una persona porque suele romper tests.*
- El job de PR (`ci.yml`) no cambia: ya verifica que `src/lib/api/generated` coincide con la copia.
- **Lo que tiene que hacer el usuario:** crear el token y el secreto. El plan lo documentará paso a paso en `docs/development/` o en el README.

## 6. Catálogo de permisos

- `PERMISSIONS` en `src/lib/permissions/catalog.ts` suma 19: `property.read_unpublished|publish|close|moderate`, `agent_request.create|read_sent|close_sent|read_received|handle_received`, `property_report.create|read_sent`, `moderation.read|decide`, `agency.suspend|reactivate`, `mls_staff.read|invite|terminate`, `tenant_summary.read`. Total 43.
- **Mi decisión:** el test deja de leer `docs/backend/contexto-para-frontend.md` (no está versionado en el backend; solo existe en disco) y compara contra `docs/backend/permissions.json`. La prueba de «no incluye permisos de sistema» usa los 13 nombres `system` actuales.
- **Mi decisión:** `contexto-para-frontend.md` se queda como documentación, con una nota arriba que indica que la fuente de los permisos es `permissions.json`.
- Los `mls_staff.*` y `tenant_summary.read` son de la consola de plataforma (admin.api). Entran al catálogo porque son de audiencia `user` y el plan los pide; ninguna pantalla los usa hasta la fase 9.

## 7. Pantalla de estado de la inmobiliaria (`agency_not_active`)

Hoy emiten ese 403: la guarda de `properties` (lectura y escritura) y la aceptación de invitaciones. `/me` ya trae `membership.agencyStatus` (en el contrato es `string | null`, no un enum).

- **Manejador global** (`src/features/auth/session/handlers.ts`): `onForbidden` con `code === 'agency_not_active'` → `navigate({ to: '/inmobiliaria-inactiva' })`. Como hoy con `two_factor_required` y `no_membership`.
- **Ruta** `/inmobiliaria-inactiva` (fuera de `_protegido`, para no cargar el shell). Tendrá una regla de guarda nueva, `'agency-inactive'`, en `guard.ts`: sin sesión → login; sin membresía → `/sin-acceso`; 2FA pendiente → `/activar-2fa`; inmobiliaria activa o `agencyStatus` nulo → `/`.
- **Pantalla** `AgencyStatusPage`: lee `agencyStatus` de `/me` y muestra título, explicación y siguiente paso en español (textos en `lib/i18n/es.ts`):

| `agencyStatus` | Etiqueta | Mensaje |
|---|---|---|
| `pending` | Pendiente | En revisión por el MLS. |
| `changes_requested` | Devuelta | El MLS pidió cambios (editar y reenviar llega en la fase 2). |
| `rejected` | Rechazada | La solicitud fue rechazada. |
| `suspended` | Suspendida | El MLS suspendió la inmobiliaria. |
| `terminated` | Dada de baja | *Mi decisión: el usuario no lo listó, pero el backend lo tiene.* |
| otro valor | Estado genérico «Tu inmobiliaria no está activa» | Defensa ante valores futuros, porque el contrato es un `string`. |

  Acciones: «Volver a intentar» (invalida `/me` y va a `/`) y «Cerrar sesión». Usa los componentes de estado comunes existentes, con estados de carga y error.
- **Mi decisión: solo reactivo.** No se redirige en `beforeLoad` por `agencyStatus`, porque el backend sí permite a una inmobiliaria no activa leer y editar su solicitud (fase 2), y bloquear el shell entero lo impediría. En esta fase ninguna pantalla llama a `properties`, así que la ruta queda preparada. Su comportamiento se prueba con tests del manejador y de la pantalla.
- La ruta nueva es pública para el manejador de 401 (ver §8).

## 8. Ajustes

- **Fechas:** `src/features/agencies/format.ts` deja de fijar `'es-CO'` y `America/Bogota`. *Mi decisión:* `formatDate(iso, { locale, timeZone })` con `me.config.locale` y `me.config.timezone` (el contrato trae ambos), más un hook `useFormatDate()` que los toma del contexto de sesión. Los dos usos actuales (`AgencyDetailCard` y `AgenciesListScreen`) pasan al hook. Los formateadores se cachean por `locale + timeZone`.
- **`PUBLIC_PATHS`:** se deriva del árbol de rutas generado: todas las rutas hoja que **no** cuelgan de `_protegido`. Se expone como función pura (`publicPaths(routeTree)`) con un test que verifica que incluye `/iniciar-sesion` y `/inmobiliaria-inactiva` y excluye `/` y `/agencias`. `installAuthHandlers` la recibe por dependencia.
- **Exportaciones sin uso:** se detectan con `pnpm dlx knip` en una sola ejecución, sin añadirlo como dependencia (*mi decisión*, para no sumar herramienta ni configuración en esta fase). Se elimina lo que no use nadie. **Excepción:** `propertyDetailResponseSchema` y `PropertyDetailResponse` se quedan porque la fase 4 los usará (el plan condiciona su borrado a planear la fase 4). El código generado no se toca.

## 9. Spec del roadmap

En `docs/superpowers/specs/2026-10-31-roadmap-frontend-design.md`:

- Visión (§1) y actores (§2): el front sirve también a `broker`, `agent`, `assistant` y `read_only`.
- Non-goals: se quitan esos cuatro roles. **Mi decisión:** también se quita «Portal de postulación de agencias», porque la fase 2 del plan es justamente ese alta. Se mantiene la nota de que el registro de cuenta (sign-up) es una decisión de producto pendiente.
- §9 (roadmap de fases): se reemplaza por el orden de `docs/plan-front-mvp.md` (0 cimientos → 1 panel MLS → 2 alta de inmobiliaria → 3 equipo → 4 búsqueda y ficha → 5 alta y edición → 6 ciclo de vida → 7 solicitudes → 8 mapa → 9 consola de plataforma), con sus dependencias y los prerrequisitos B-a…B-e. Las fases ya hechas (fundación, autenticación, shell, revisión de agencias, sistema visual) quedan como «Hecho» en una tabla de historial. **Mi decisión:** el trabajo en curso del worktree `fase-04b-equipo-inmobiliaria` se marca como «en curso, equivale a la fase 3 del plan».
- Cabecera: fuente de verdad del backend → `docs/backend/openapi.json` + `permissions.json` @ `44e87fc`.

## 10. Restricciones

- Reglas de `CLAUDE.md` (plan aprobado antes de código, tipos del contrato, i18n, shadcn, tests con a11y y permisos, sin datos falsos fuera de `src/test/`).
- Rama propia: `feat/front-fase-0-cimientos` desde `master`.
- No tocar el repo del backend (solo lectura vía `git show`).
- Riesgo de conflicto con `fase-04b-equipo-inmobiliaria` en `openapi.json`, en el código generado y en el catálogo. Quien integre después tendrá que regenerar. Se anota en «Pendientes detectados».

## 11. Approaches considerados

**Chequeo de desfase del contrato:**
1. **Programado con token (elegido).** Diario y manual; no bloquea PRs; requiere un token de solo lectura.
2. En cada PR con token: detección inmediata, pero cada merge del backend pone en rojo los PRs del front.
3. Solo script local y hook `pre-push`: sin secretos, pero no protege en CI y depende de tener el backend clonado al lado.

**Fuente del catálogo para el test:**
1. **Lista extraída del `catalog.ts` del backend por el script de sincronización (elegida).**
2. Pedir al backend que publique los permisos en el contrato: más limpio, pero cambia el backend y bloquea la fase.
3. Seguir con `contexto-para-frontend.md`: no está versionado y ya está desfasado.

## 12. Tests

- `catalog.test.ts`: igualdad exacta con `permissions.json`, sin duplicados, sin permisos de sistema.
- `scripts/sync-contract`: función pura de extracción de permisos con un test sobre un fragmento de `catalog.ts`.
- `handlers.test.ts`: 403 `agency_not_active` navega a `/inmobiliaria-inactiva`; `/auth/*` y `/me` siguen sin intervenir; 401 en una ruta pública derivada no redirige.
- `guard.test.ts`: la regla `'agency-inactive'` en cada estado de sesión.
- `AgencyStatusPage`: un caso por estado, más el genérico; acciones; `a11y.test.tsx`.
- `format`: el mismo ISO con `es-CO` y con `en-US` da resultados distintos; respeta la zona horaria.
- `publicPaths`: inclusión y exclusión.

## 13. Lo que queda al implementador

- Nombres exactos de archivos y componentes, ubicación del hook de fechas y el copy final de la pantalla de estado (dentro de `es.ts`).
- Qué exportaciones concretas elimina `knip` (se listan en el resumen final).
- Redacción de la guía para crear el token.

## 14. Pendientes detectados (fuera de alcance)

- `docs/analisis-frontend.md` no existe.
- `MeResponse.membership.agencyStatus` es `string` y no un enum en el contrato. Sería una mejora del backend.
- `docs/frontend/contexto-para-frontend.md` del backend no está versionado.
