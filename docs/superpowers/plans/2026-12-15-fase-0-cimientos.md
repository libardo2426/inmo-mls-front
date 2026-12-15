# Fase 0: cimientos (contrato, permisos y alcance) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alinear el front con el backend en `origin/main` @ `44e87fc`: contrato y código generado, catálogo de permisos, chequeo programado del desfase, pantalla para el 403 `agency_not_active`, ajustes (locale, `PUBLIC_PATHS`, exportaciones) y roadmap.

**Architecture:** Un script TypeScript (`scripts/contract.ts`, ejecutado con Node 24 sin compilar) lee el contrato y el catálogo del backend con `git show <ref>:<ruta>`. Escribe `docs/backend/openapi.json` y `docs/backend/permissions.json`, o en modo check los compara. El catálogo del front se prueba contra `permissions.json`. La sesión gana una regla de guarda y una ruta `/inmobiliaria-inactiva`; el manejador global de 403 navega a ella.

**Tech Stack:** Vite, React 19, TanStack Router/Query, Zod 4, `@hey-api/openapi-ts`, Vitest + MSW, GitHub Actions, Node ≥ 24.

**Spec:** `docs/superpowers/specs/2026-12-15-fase-0-cimientos-design.md`

## Global Constraints

- Reglas de `CLAUDE.md`: tipos solo del código generado vía `src/lib/api/schemas.ts`; textos en `src/lib/i18n/es.ts`; fechas con `me.config.locale`; nunca comparar roles; shadcn/ui; sin datos falsos fuera de `src/test/` (y del fixture existente `src/lib/api/__fixtures__/me.json`).
- Rama: `feat/front-fase-0-cimientos` desde `master`.
- No escribir en el repo del backend: solo `git fetch` y `git show`.
- Backend: `BACKEND_REPO` (por defecto `../innmo-mls`), `BACKEND_REF` (por defecto `origin/main`). Rutas en el backend: `apps/core-api/openapi.json` y `libs/shared/permissions/src/lib/catalog.ts`.
- No tocar `src/lib/api/generated/**` a mano ni `src/routeTree.gen.ts`.
- Commits convencionales en español (commitlint), terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Al final: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build` en verde.

## Review Focus

1. **`/me` en caché obsoleta (dice `active`) y el backend responde `agency_not_active`.** Sin refrescar `/me`, la guarda devolvería a `/` y se repetiría el 403 en bucle. El manejador debe invalidar `ME_QUERY_KEY` antes de navegar (Task 5).
2. **Un 403 `agency_not_active` estando ya en `/inmobiliaria-inactiva`.** No debe volver a navegar (Task 5).
3. **`me.config.locale` o `timezone` inválidos (p. ej. `es_CO`).** `Intl` lanza `RangeError` y rompería la pantalla. Debe caer al locale por defecto del navegador o a UTC sin lanzar (Task 6).
4. **Backend inaccesible o ref inexistente al sincronizar.** Error claro, salida ≠ 0 y **sin escrituras parciales** (Task 1).
5. **Un `catalog.ts` del backend con una fábrica nueva o desconocida.** La extracción debe fallar nombrando la entrada, no omitirla (Task 1).

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `scripts/contract.ts` (crear) | Lógica pura: `extractUserPermissions`, `readBackend`, `diffContract` y la CLI `sync`/`check`. |
| `scripts/contract.test.ts` (crear) | Tests de la extracción y de `diffContract`. |
| `docs/backend/openapi.json`, `docs/backend/permissions.json`, `docs/backend/SOURCE` | Copias del backend (las escribe el script). |
| `.github/workflows/contract-drift.yml` (crear) | Chequeo diario y manual. |
| `src/lib/permissions/catalog.ts` y su test | 43 permisos; el test compara con `permissions.json`. |
| `src/features/auth/session/public-paths.ts` (crear) | `publicPaths(routeTree)`. |
| `src/features/auth/session/{guard,handlers}.ts` | Regla `'agency-inactive'` y manejo del 403. |
| `src/routes/inmobiliaria-inactiva.tsx`, `src/features/auth/screens/AgencyStatusPage.tsx` (crear) | Ruta y pantalla de estado. |
| `src/lib/format/date.ts` (crear), `src/features/agencies/format.ts` (borrar) | Formato de fechas por locale y zona. |

---

### Task 1: Script de sincronización del contrato

**Files:**
- Create: `scripts/contract.ts`, `scripts/contract.test.ts`
- Modify: `package.json` (scripts), `tsconfig.node.json` (`include` += `scripts/contract.ts`, `scripts/contract.test.ts`)

**Interfaces:**
- Produces:
  - `extractUserPermissions(catalogSource: string): string[]`: nombres ordenados de audiencia `user`.
  - `readBackend(opts: { repo: string; ref: string }): { openapi: string; permissions: string[]; commit: string }`
  - `diffContract(current: { openapi: string; permissions: string }, next: { openapi: string; permissions: string }): string[]`: lista de archivos que difieren (`'docs/backend/openapi.json'`, `'docs/backend/permissions.json'`).
  - `serializePermissions(list: string[]): string` = `JSON.stringify(list, null, 2) + '\n'`.
  - CLI: `node scripts/contract.ts sync|check`.
  - Scripts de `package.json`: `"contract:sync": "node scripts/contract.ts sync"` y `"contract:check": "node scripts/contract.ts check"`.

- [ ] **Step 1: Crear la rama**

```bash
git switch -c feat/front-fase-0-cimientos
```

- [ ] **Step 2: Escribir los tests que fallan** en `scripts/contract.test.ts`

```ts
const CATALOG = `
export const PERMISSIONS = {
  'property.read': read(['network']),
  /** comentario */
  'property.moderate': networkAdmin('write'),
  'agency.list': write(['agency']),
  'media.process': system,
} as const;`;

it('extrae solo los permisos de usuario, ordenados', () => {
  expect(extractUserPermissions(CATALOG)).toEqual(['agency.list', 'property.moderate', 'property.read']);
});
it('falla con una fábrica desconocida nombrando la entrada', () => {
  expect(() => extractUserPermissions(`'x.y': otro(['agency']),`)).toThrow(/x\.y.*otro/);
});
it('falla si no encuentra ninguna entrada', () => {
  expect(() => extractUserPermissions('export const PERMISSIONS = {}')).toThrow(/ninguna entrada/i);
});
it('diffContract lista solo los archivos distintos', () => {
  expect(diffContract({ openapi: 'a', permissions: 'p' }, { openapi: 'a', permissions: 'q' }))
    .toEqual(['docs/backend/permissions.json']);
});
it('readBackend con un ref inexistente lanza un error que nombra repo y ref', () => {
  expect(() => readBackend({ repo: '.', ref: 'no-existe-xyz' })).toThrow(/no-existe-xyz/);
});
```

- [ ] **Step 3: Verificar que fallan**

Run: `pnpm vitest run scripts/contract.test.ts`
Expected: FAIL (el módulo no existe).

- [ ] **Step 4: Implementar `scripts/contract.ts`**

- Extracción: regex `/'([a-z_]+\.[a-z_]+)':\s*([A-Za-z]+)/g`. `read`, `write` y `networkAdmin` cuentan como `user`; `system` se descarta; cualquier otra fábrica lanza `Error("Fábrica desconocida en <nombre>: <fábrica>")`.
- `readBackend`: usa `execFileSync('git', ['-C', repo, ...])`, nunca un shell. Si `ref` empieza con `origin/`, ejecuta antes `git fetch origin --quiet`. Lee con `git show <ref>:<ruta>` y obtiene `commit` con `git rev-parse --short <ref>`. Envuelve cualquier fallo en `Error("No se pudo leer <ref> en <repo>: …")`.
- `sync`: calcula todo en memoria **antes** de escribir. Escribe `openapi.json` byte a byte, `permissions.json` con `serializePermissions` y `SOURCE` con `<commit>\n`, y luego ejecuta `pnpm api:generate`.
- `check`: imprime los archivos que difieren y sale con 1; si no difiere nada, sale con 0. `SOURCE` no se compara.
- Guarda la CLI con `if (import.meta.url === pathToFileURL(process.argv[1]!).href)` para que el test pueda importar el módulo.

- [ ] **Step 5: Verificar que pasan, más `pnpm typecheck` y `pnpm lint`**

Expected: PASS y sin errores.

- [ ] **Step 6: Commit**

```bash
git add scripts/contract.ts scripts/contract.test.ts package.json tsconfig.node.json
git commit -m "build(contrato): script contract:sync y contract:check contra el backend"
```

---

### Task 2: Sincronizar el contrato y reparar lo que se rompa

**Files:**
- Modify (script): `docs/backend/openapi.json`, `src/lib/api/generated/**`
- Create (script): `docs/backend/permissions.json`, `docs/backend/SOURCE`
- Modify: `src/lib/api/__fixtures__/me.json`, `src/test/fixtures.ts` y otros que fallen

**Interfaces:**
- Consumes: `pnpm contract:sync` (Task 1).
- Produces: `docs/backend/permissions.json` con 43 nombres; `MeResponse['user']['twoFactorChannel']: 'app' | 'email'`.

- [ ] **Step 1: Sincronizar**

Run: `pnpm contract:sync`
Expected: `SOURCE` = `44e87fc` (o posterior); `permissions.json` con 43 entradas; generación sin errores.

- [ ] **Step 2: Ejecutar todo y anotar lo que falla**

Run: `pnpm typecheck && pnpm test`
Expected: fallos por `twoFactorChannel` ausente en los fixtures de `/me` y por el test del catálogo (este último se arregla en la Task 3; aquí no se toca).

- [ ] **Step 3: Reparar los fixtures**

Añadir `"twoFactorChannel": "app"` a `user` en `me.json`. Revisar si `meFixture` u otros constructores de `/me` en `src/test/` necesitan el campo. No tocar las pantallas salvo que fallen por el contrato.

- [ ] **Step 4: Verificar**

Run: `pnpm typecheck && pnpm vitest run --exclude src/lib/permissions/catalog.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add docs/backend src/lib/api src/test
git commit -m "chore(contrato): sincronizar openapi con el backend @ 44e87fc"
```

---

### Task 3: Catálogo de permisos contra `permissions.json`

**Files:**
- Modify: `src/lib/permissions/catalog.ts`, `src/lib/permissions/catalog.test.ts`, `docs/backend/contexto-para-frontend.md` (nota al inicio)

**Interfaces:**
- Consumes: `docs/backend/permissions.json` (Task 2).
- Produces: `PERMISSIONS` con 43 entradas; `Permission` lo incluye.

- [ ] **Step 1: Reescribir el test**

```ts
import backendPermissions from '../../../docs/backend/permissions.json';
const SYSTEM = ['media.process','upload.cleanup','mandate.expire','mandate.notify_expiry','agency_suspension.apply','notification.send','outbox.dispatch','outbox.purge','audit.verify_chain','audit.ensure_partitions','config_audit.deliver','user_index.write','duplicate_candidate.record'];

it('coincide exactamente con los permisos de usuario del backend', () => {
  expect([...PERMISSIONS].sort()).toEqual([...backendPermissions].sort());
});
it('no tiene duplicados', ...);          // se mantiene
it('no incluye permisos de sistema', () => { for (const n of SYSTEM) expect(PERMISSIONS).not.toContain(n); });
```

- [ ] **Step 2: Verificar que falla**

Run: `pnpm vitest run src/lib/permissions/catalog.test.ts`
Expected: FAIL (faltan 19).

- [ ] **Step 3: Añadir los 19 a `PERMISSIONS`**

Agruparlos por recurso, en el orden del catálogo del backend: `property.publish`, `property.close`, `property.moderate`, `property.read_unpublished`, `agent_request.create|read_sent|close_sent|read_received|handle_received`, `property_report.create|read_sent`, `moderation.read|decide`, `agency.suspend|reactivate`, `mls_staff.read|invite|terminate` y `tenant_summary.read`. Actualizar el JSDoc para que diga que la fuente es `docs/backend/permissions.json` (vía `pnpm contract:sync`).

- [ ] **Step 4: Añadir una nota al inicio de `docs/backend/contexto-para-frontend.md`**

> Nota: la lista de permisos válida es `docs/backend/permissions.json`, que genera `pnpm contract:sync`. La tabla de este documento puede estar desactualizada.

- [ ] **Step 5: Ejecutar `pnpm test` y `pnpm typecheck`**

Expected: PASS.

- [ ] **Step 6: Commit**

`feat(permisos): catálogo con los 43 permisos de usuario del backend`

---

### Task 4: Chequeo programado del desfase en CI

**Files:**
- Create: `.github/workflows/contract-drift.yml`
- Modify: `README.md` (sección «Contrato con el backend»)

- [ ] **Step 1: Escribir el workflow**

- Disparadores: `schedule: cron '0 11 * * *'` (06:00 en Colombia) y `workflow_dispatch`.
- Permisos: `contents: read`.
- Pasos:
  1. Checkout del front, `pnpm/action-setup@v6`, `setup-node@v7` con `.nvmrc` y `pnpm install --frozen-lockfile --ignore-scripts` (las mismas versiones que `ci.yml`).
  2. Checkout del backend con `repository: libardo2426/inmo-mls`, `ref: main`, `path: backend`, `token: ${{ secrets.BACKEND_READ_TOKEN }}` y `fetch-depth: 1`.
  3. `pnpm contract:check` con `BACKEND_REPO: backend` y `BACKEND_REF: HEAD` en `env`.
- Si falta el secreto, el paso del backend falla con un mensaje de GitHub. Eso basta.

- [ ] **Step 2: Escribir la sección del README**

Debe cubrir:
- Qué hacen `pnpm contract:sync` y `pnpm contract:check`, y las variables `BACKEND_REPO` y `BACKEND_REF`.
- Cuándo sincronizar.
- Cómo crear el token: GitHub → Settings → Developer settings → Fine-grained tokens, con acceso solo al repo `inmo-mls`, permiso **Contents: Read-only** y vencimiento de 1 año.
- Cómo guardarlo como secreto `BACKEND_READ_TOKEN` en el repo del front.
- Qué hacer cuando el job falla.

- [ ] **Step 3: Verificar el contrato y el formato**

Run: `pnpm contract:check && pnpm format:check`
Expected: el check sale con 0 (recién sincronizado) y el formato pasa.

- [ ] **Step 4: Commit**

`ci(contrato): chequeo diario del desfase con el backend`

---

### Task 5: `PUBLIC_PATHS` del router y manejo de `agency_not_active`

**Files:**
- Create: `src/features/auth/session/public-paths.ts` y su test, `src/routes/inmobiliaria-inactiva.tsx`, `src/features/auth/screens/AgencyStatusPage.tsx` y su test
- Modify: `src/features/auth/session/{handlers,guard}.ts` y sus tests, `src/app/bootstrap.tsx`, `src/lib/i18n/es.ts`, `src/features/auth/a11y.test.tsx`

**Interfaces:**
- Produces:
  - `publicPaths(tree: AnyRoute): ReadonlySet<string>`: `fullPath` de las rutas hoja que no descienden de `/_protegido`.
  - `Deps` de `installAuthHandlers` += `publicPaths: ReadonlySet<string>`.
  - `GuardRule` += `'agency-inactive'`.
  - `AgencyStatusPage({ agencyStatus }: { agencyStatus: string | null })`.
  - `es.auth.agencyStatus`: `{ title, retry, logout, generic: { label, help }, statuses: { pending, changes_requested, rejected, suspended, terminated } }`, cada estado `{ label, help }`.

- [ ] **Step 1: Escribir los tests que fallan**

- `public-paths.test.ts`: `publicPaths(routeTree)` contiene `/iniciar-sesion`, `/verificar`, `/sin-acceso` y `/inmobiliaria-inactiva`, y **no** contiene `/` ni `/agencias`.
- `guard.test.ts`, regla `'agency-inactive'`:
  - `anonymous` → login con redirect.
  - `no-membership` → `/sin-acceso`.
  - `two-factor-required` → `/activar-2fa`.
  - `authenticated` con `agencyStatus: 'pending'` → `null`.
  - `authenticated` con `'active'` o `null` → `{ to: '/' }`.
  - `unavailable` → `/mantenimiento`.
  - `offline` → `/sin-conexion`.
- `handlers.test.ts` (pasar `publicPaths` al `install`):
  - 403 `agency_not_active` en `/properties` → `navigate({ to: '/inmobiliaria-inactiva' })`.
  - **(Review Focus 1)** Tras ese 403, `queryClient.getQueryState(ME_QUERY_KEY)?.isInvalidated` es `true`, o la query ya no existe.
  - **(Review Focus 2)** Con `currentPath` = `/inmobiliaria-inactiva`, ese 403 no navega.
  - 401 estando en `/inmobiliaria-inactiva` no navega.
  - Los tests existentes siguen pasando.
- `AgencyStatusPage.test.tsx`, con `mountApp` y MSW sobre `/me` y `meFixture`, en la ruta `/inmobiliaria-inactiva`:
  - `it.each` sobre los 5 estados: muestra `es.auth.agencyStatus.statuses[s].label` y su `help`.
  - Un valor desconocido (`'otro'`) muestra `generic`.
  - «Volver a intentar», con `/me` ya `active`, termina en el Inicio.
  - «Cerrar sesión» termina en el login.
- `a11y.test.tsx`: sumar `/inmobiliaria-inactiva` con `agencyStatus: 'suspended'`.

- [ ] **Step 2: Verificar que fallan**

Run: `pnpm vitest run src/features/auth`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `publicPaths` recorre `tree.children` en profundidad y omite el subárbol cuyo `id` es `'/_protegido'`. Se usa así: `bootstrap.tsx` importa `routeTree` y pasa `publicPaths: publicPaths(routeTree)`. Borrar la constante `PUBLIC_PATHS`.
- `onForbidden`, con `code === 'agency_not_active'`: si `pathnameOf(currentPath())` ya es `/inmobiliaria-inactiva`, no hace nada. Si no, ejecuta `void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY })` y `navigate({ to: '/inmobiliaria-inactiva' })`. Actualizar el JSDoc.
- `guard.ts`: implementar la regla `'agency-inactive'` según los tests. Decidir por `me.membership?.agencyStatus` (no por rol).
- La ruta usa `beforeLoad`: `enforce('agency-inactive', …)` y devuelve `{ me }` como `_protegido.tsx`. El componente toma `me` de `Route.useRouteContext()` y renderiza `<AgencyStatusPage agencyStatus={me.membership?.agencyStatus ?? null} />`.
- La página reutiliza `AuthCard` y `LogoutButton` (como `NoAccessPage`). «Volver a intentar» usa el `Button` de shadcn: `invalidateQueries(ME_QUERY_KEY)` y luego `navigate({ to: '/' })`.
- Textos en `es.ts`:

| Estado | Etiqueta | Mensaje |
|---|---|---|
| `pending` | Pendiente | Su inmobiliaria está en revisión por el MLS. Le avisaremos cuando termine. |
| `changes_requested` | Devuelta | El MLS pidió cambios en la solicitud de su inmobiliaria. |
| `rejected` | Rechazada | El MLS rechazó la solicitud de su inmobiliaria. |
| `suspended` | Suspendida | El MLS suspendió su inmobiliaria. Comuníquese con el MLS para más información. |
| `terminated` | Dada de baja | Su inmobiliaria fue dada de baja del MLS. |
| `generic` | Tu inmobiliaria no está activa | Comuníquese con el MLS para más información. |

  Título de la pantalla: «Estado de su inmobiliaria».

- [ ] **Step 4: Verificar**

Run: `pnpm vitest run src/features/auth src/app && pnpm typecheck && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

`feat(sesion): pantalla de estado de la inmobiliaria ante 403 agency_not_active y rutas públicas del router`

---

### Task 6: Fechas con el locale y la zona del país

**Files:**
- Create: `src/lib/format/date.ts`, `src/lib/format/date.test.ts`
- Delete: `src/features/agencies/format.ts`
- Modify: `src/features/agencies/components/AgencyDetailCard.tsx`, `src/features/agencies/screens/AgenciesListScreen.tsx`, `AgenciesListScreen.test.tsx:106` (título del caso)

**Interfaces:**
- Produces:
  - `formatDate(iso: string, opts: { locale: string; timeZone: string }): string`: día, mes y año de 2, 2 y 4 dígitos; formateadores cacheados por `locale|timeZone`.
  - `useFormatDate(): (iso: string) => string`: toma `useMe().config.locale` y `.timezone`.

- [ ] **Step 1: Escribir los tests que fallan**

```ts
const iso = '2026-03-04T03:00:00Z';
it('respeta el locale', () => {
  expect(formatDate(iso, { locale: 'es-CO', timeZone: 'UTC' })).toBe('04/03/2026');
  expect(formatDate(iso, { locale: 'en-US', timeZone: 'UTC' })).toBe('03/04/2026');
});
it('respeta la zona horaria', () => {
  expect(formatDate(iso, { locale: 'es-CO', timeZone: 'America/Bogota' })).toBe('03/03/2026');
});
it('no lanza con locale o zona inválidos (Review Focus 3)', () => {
  expect(() => formatDate(iso, { locale: 'es_CO', timeZone: 'Nada/Nada' })).not.toThrow();
});
```

- [ ] **Step 2: Verificar que fallan**

Run: `pnpm vitest run src/lib/format`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Ante un `RangeError` del `locale`, reintentar con `undefined`; ante uno de la zona, reintentar con `'UTC'`. Cambiar los dos usos a `const formatDate = useFormatDate()`. Borrar `features/agencies/format.ts`. En el test de la lista, quitar «en es-CO» del título; la aserción sigue válida porque el fixture trae `locale` `es-CO`.

- [ ] **Step 4: Verificar**

Run: `pnpm test && pnpm typecheck`
Expected: PASS. `grep -rn "'es-CO'" src --include=*.ts --include=*.tsx | grep -v test` → sin resultados.

- [ ] **Step 5: Commit**

`fix(i18n): fechas con me.config.locale y timezone`

---

### Task 7: Eliminar exportaciones sin uso

**Files:** los que señale knip.

- [ ] **Step 1: Detectar**

Run: `pnpm dlx knip --include exports,types --no-exit-code`
Anotar la salida.

- [ ] **Step 2: Eliminar**

Borrar o des-exportar lo que nadie usa. **Excluir:**
- `src/lib/api/generated/**`
- `src/routeTree.gen.ts`
- `src/components/ui/**` (shadcn)
- `propertyDetailResponseSchema` y `PropertyDetailResponse` (los usará la fase 4)
- lo que solo usen los tests de `src/test/`

- [ ] **Step 3: Verificar**

Run: `pnpm lint && pnpm typecheck && pnpm test`
Expected: PASS.

- [ ] **Step 4: Commit**

`refactor: eliminar exportaciones sin uso`. El cuerpo del commit lista lo eliminado.

---

### Task 8: Roadmap del front

**Files:** Modify `docs/superpowers/specs/2026-10-31-roadmap-frontend-design.md`

- [ ] **Step 1: Editar según §9 de la spec**

1. Cabecera: la fuente de verdad pasa a `docs/backend/openapi.json` + `permissions.json` @ `44e87fc`.
2. Visión y actores: el front también sirve a `broker`, `agent`, `assistant` y `read_only`.
3. Non-goals: quitar la línea de esos roles y la de «Portal de postulación de agencias». Conservar como pendiente de producto el registro de cuenta (sign-up).
4. Reemplazar §9 por:
   - Una tabla «Historial (hecho)» con las fases ya hechas.
   - Una tabla con las fases 0–9 de `docs/plan-front-mvp.md`, con sus dependencias.
   - Los prerrequisitos B-a…B-e.
   - La fase 3 marcada «en curso (`fase-04b-equipo-inmobiliaria`)».
5. Añadir una línea de cambio con fecha 2026-12-15.

- [ ] **Step 2: Verificar**

Run: `grep -n "Non-goals" -A8 docs/superpowers/specs/2026-10-31-roadmap-frontend-design.md`
Expected: no aparecen `broker`, `agent`, `assistant` ni `read_only`.

- [ ] **Step 3: Commit, junto con la spec y este plan**

```bash
git add docs/superpowers
git commit -m "docs(roadmap): alcance para todos los roles y orden del plan MVP del front"
```

---

### Task 9: Verificación final y resumen

- [ ] **Step 1: Verificación completa**

Run: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build && pnpm contract:check`
Expected: todo en verde y `contract:check` con 0.

- [ ] **Step 2: Comprobar a mano en `pnpm dev`, a 375 px y en escritorio**

- `/inmobiliaria-inactiva` con un usuario cuya inmobiliaria está `pending`.
- La lista y el detalle de agencias con las fechas.

- [ ] **Step 3: Resumen al usuario**

- Qué cambió.
- Diferencias del contrato en `/me`, `/agencies` y territory.
- Exportaciones eliminadas.
- Pendientes detectados: `analisis-frontend.md`, `agencyStatus` sin enum, `contexto-para-frontend.md` sin versionar, conflicto previsible con `fase-04b` (regenerar tras integrar).
- Cómo probarlo con cada rol:
  - admin y compliance: agencias y fechas.
  - broker de inmobiliaria `pending`/`suspended`: pantalla de estado al recibir el 403.
  - agent, assistant y read_only: sin cambios visibles.
- El paso pendiente del token `BACKEND_READ_TOKEN`.
