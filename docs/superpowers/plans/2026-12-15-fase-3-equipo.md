# Fase 3: equipo de la inmobiliaria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar los cuatro huecos de la fase 3: renuncia con confirmación fuerte, filtro de invitaciones en la URL, prueba de permisos de `read_only` y a11y de invitaciones.

**Architecture:** Se extiende lo entregado en la F4b, sin rutas, hooks ni componentes nuevos. `LeaveAgencyDialog` gana el campo de confirmación; `/equipo` es dueña de `?estado=` y lo pasa por props a `InvitationsSection`, que queda controlada.

**Tech Stack:** React 19, TanStack Router y Query, shadcn/ui, Zod 4, Vitest 5 + Testing Library + MSW 3.

**Spec:** `docs/superpowers/specs/2026-12-15-fase-3-equipo-design.md`

## Global Constraints

- Palabra de confirmación: `RENUNCIAR`, comparada con `trim()` y sin distinguir mayúsculas.
- Parámetro de URL: `estado`, valores `pending | expired | accepted | cancelled`; ausente o inválido = `pending`. El enum se toma del Zod generado vía `@/lib/api/schemas`, no se reescribe.
- Todo texto nuevo en `src/lib/i18n/es.ts`. Controles de shadcn/ui (`Input`, `Label`).
- Sin imports entre features (ADR-0001); la ruta compone. Sin comparar roles.
- Sin cambios en el catálogo de permisos. Fixtures solo en `src/test/`.
- Fuera de alcance: buscador, filtro por rol, `/perfil`, `NativeSelect` existentes, regex de `InviteMemberDialog`, docs del backend.
- Rama `feat/front-fase-3-equipo`. **Nunca incluir `pnpm-lock.yaml`** (ya estaba modificado): `git add` con rutas explícitas, jamás `-A` ni `.`.
- `pnpm` no está en el PATH de esta máquina: usar `npm test`, `npm run lint`, `npm run typecheck`.
- Línea base en `master` (2026-12-15): 110 archivos, 975 tests en verde; lint y typecheck limpios. La suite completa tarda ~3 min.

## Review Focus

1. La persona cancela con `RENUNCIAR` ya escrito y vuelve a abrir el diálogo: debe aparecer vacío y bloqueado. → Task 1
2. Doble Enter mientras la renuncia está en vuelo: debe salir un solo POST. → Task 1
3. El backend responde `last_broker`: el mensaje se ve y lo escrito se conserva para reintentar. → Task 1
4. Atrás/adelante del navegador tras cambiar el filtro: select y tabla deben seguir a la URL. → Task 2
5. Cambiar a Miembros y volver a Invitaciones (la pestaña se desmonta): el filtro no debe volver a `pending`. → Task 2

---

### Task 1: Confirmación fuerte al renunciar

**Files:**
- Modify: `src/features/members/components/LeaveAgencyDialog.tsx`
- Modify: `src/lib/i18n/es.ts` (bloque `members.leave`, ~línea 611)
- Test: `src/features/members/components/LeaveAgencyDialog.test.tsx`
- Test: `src/app/shell/UserMenu.test.tsx`
- Test: `src/features/auth/screens/AgencyStatusPage.test.tsx`

**Interfaces:**
- Produces: `es.members.leave.confirmWord = 'RENUNCIAR'`, `es.members.leave.confirmLabel = 'Escriba RENUNCIAR para confirmar'`. Las props de `LeaveAgencyDialog` no cambian.

- [ ] **Step 1: Crear la rama y guardar spec y plan**

```bash
git switch -c feat/front-fase-3-equipo
git add docs/superpowers/specs/2026-12-15-fase-3-equipo-design.md docs/superpowers/plans/2026-12-15-fase-3-equipo.md
git commit -m "docs(equipo): diseño y plan de la fase 3"
```

- [ ] **Step 2: Escribir los tests que fallan** en `LeaveAgencyDialog.test.tsx`

Helpers nuevos:

```ts
const field = () => screen.getByRole('textbox', { name: es.members.leave.confirmLabel });
const confirmWord = () => userEvent.type(field(), es.members.leave.confirmWord);
```

Casos nuevos y sus aserciones:

```ts
it.each(['', 'RENUNCI', 'RENUNCIAR YA', 'salir'])('con «%s» el botón está deshabilitado', async (value) => {
  mockLeave();
  setup();
  if (value) await userEvent.type(field(), value);
  expect(submit()).toBeDisabled();
});

it.each(['RENUNCIAR', 'renunciar', '  Renunciar  '])('con «%s» el botón se habilita', async (value) => {
  mockLeave();
  setup();
  await userEvent.type(field(), value);
  expect(submit()).toBeEnabled();
});

it('Enter sin la palabra no envía', async () => {
  const seen = mockLeave();
  const { onDone } = setup();
  await userEvent.type(field(), 'RENUNC{Enter}');
  expect(seen.calls).toBe(0);
  expect(onDone).not.toHaveBeenCalled();
});
```

- `dos Enter seguidos envían una sola vez`: handler de MSW que espera una promesa controlada por el test; escribir la palabra, `{Enter}{Enter}`, esperar `calls === 1`, resolver con 204, esperar `onDone` una vez y `calls` sigue en 1.
- Al test existente de `last_broker` añadir `await confirmWord()` antes del clic y, tras el mensaje, `expect(field()).toHaveValue('RENUNCIAR')` y `expect(submit()).toBeEnabled()`.
- Al test existente `confirmar hace POST…` añadir `await confirmWord()` antes del clic.

- [ ] **Step 3: Verificar que fallan**

Run: `npm test -- src/features/members/components/LeaveAgencyDialog.test.tsx`
Expected: FAIL, no existe el textbox de confirmación.

- [ ] **Step 4: Implementar**

Añadir las dos claves a `es.members.leave`. En el diálogo: estado local `typed: string`, `Label` + `Input` (`id="leave-confirm"`, `autoComplete="off"`, `autoCapitalize="characters"`, `spellCheck={false}`) entre el header y el error, deshabilitado mientras `mutation.isPending`. `canSubmit` suma `typed.trim().toLocaleUpperCase() === text.confirmWord`; la guarda de `submit` ya lo cubre para Enter.

- [ ] **Step 5: Verificar que pasan**

Run: `npm test -- src/features/members/components/LeaveAgencyDialog.test.tsx`
Expected: PASS.

- [ ] **Step 6: Ajustar los dos recorridos completos**

En `UserMenu.test.tsx` (caso del agent) y `AgencyStatusPage.test.tsx` (`quien puede renunciar lo hace desde aquí…`), escribir `es.members.leave.confirmWord` en el textbox `es.members.leave.confirmLabel` del diálogo antes del clic en `submit`.

Añadir en `UserMenu.test.tsx` el caso `reabrir el diálogo lo muestra vacío y bloqueado`: abrir, escribir la palabra, clic en `es.members.leave.cancel`, abrir de nuevo desde el menú; aserciones: textbox `toHaveValue('')`, botón `toBeDisabled()`, `state.left === 0`.

- [ ] **Step 7: Verificar**

Run: `npm test -- src/features/members/components/LeaveAgencyDialog.test.tsx src/app/shell/UserMenu.test.tsx src/features/auth/screens/AgencyStatusPage.test.tsx`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/features/members/components/LeaveAgencyDialog.tsx src/features/members/components/LeaveAgencyDialog.test.tsx src/lib/i18n/es.ts src/app/shell/UserMenu.test.tsx src/features/auth/screens/AgencyStatusPage.test.tsx
git commit -m "feat(equipo): confirmación fuerte al dejar la inmobiliaria"
```

---

### Task 2: Filtro de estado de invitaciones en la URL

**Files:**
- Modify: `src/routes/_protegido/equipo.tsx`
- Modify: `src/features/invitations/components/InvitationsSection.tsx`
- Modify: `src/lib/api/schemas.ts` (junto a `invitationPageSchema`, línea 38)
- Test: `src/features/members/team-route.test.tsx`
- Test: `src/features/invitations/components/InvitationsSection.test.tsx`

**Interfaces:**
- Produces:
  - `export const invitationStatusSchema = invitationPageSchema.shape.items.element.shape.status` en `@/lib/api/schemas`
  - `InvitationsSection(props: { agencyId: string; status: InvitationStatus; onStatusChange: (status: InvitationStatus) => void })`
  - search de `/equipo`: `{ tab: 'miembros' | 'invitaciones'; estado?: InvitationStatus }`

- [ ] **Step 1: Escribir los tests de ruta que fallan** en `team-route.test.tsx`

Extender `backend()` para que `seen` incluya `statuses: (string | null)[]`, con el `status` de cada GET de invitaciones. Casos, en un `describe('filtro de estado en la URL')`, todos con `brokerMeFixture()`:

| Test | Arranque y acción | Aserciones |
|---|---|---|
| lee el estado de la URL | `mountApp('/equipo?tab=invitaciones&estado=expired')` | `seen.statuses[0] === 'expired'`; el combobox `es.invitations.filterLabel` tiene valor `expired` |
| valor inválido cae en pending | `…&estado=cualquiera` | `seen.statuses` es `['pending']`; combobox `pending` |
| elegir escribe la URL | `?tab=invitaciones`, `selectOptions(…, 'accepted')` | `history.location.search` contiene `estado=accepted` y `tab=invitaciones`; `seen.statuses` contiene `accepted` |
| atrás restaura el filtro | lo anterior y luego `act(() => history.back())` | combobox vuelve a `pending` |
| cambiar de pestaña lo conserva | `…&estado=expired`, clic en tab Miembros, clic en tab Invitaciones | combobox `expired`; `history.location.search` contiene `estado=expired` |

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- src/features/members/team-route.test.tsx`
Expected: FAIL en los casos con `estado`, salvo posiblemente «valor inválido» (hoy siempre pide `pending`).

- [ ] **Step 3: Implementar**

- `schemas.ts`: exportar `invitationStatusSchema`.
- `equipo.tsx`: agregar `estado: invitationStatusSchema.optional().catch(undefined)` a `searchSchema`; pasar `status={estado ?? 'pending'}` y `onStatusChange`. Ambos `navigate` (pestaña y filtro) usan la forma funcional `search: (prev) => ({ ...prev, … })` para no borrar el otro parámetro. El filtro navega con push (sin `replace`), para que Atrás funcione.
- `InvitationsSection.tsx`: quitar el `useState` de `status` y usar las props.

- [ ] **Step 4: Adaptar el test unitario de la sección**

En `InvitationsSection.test.tsx`, `setup()` renderiza un wrapper local `Controlled` que guarda `status` en `useState<InvitationStatus>('pending')` y se lo pasa a la sección. Los 9 casos existentes no cambian sus aserciones.

- [ ] **Step 5: Verificar**

Run: `npm test -- src/features/members/team-route.test.tsx src/features/invitations && npm run typecheck`
Expected: PASS, typecheck sin errores.

- [ ] **Step 6: Commit**

```bash
git add src/routes/_protegido/equipo.tsx src/features/invitations/components/InvitationsSection.tsx src/features/invitations/components/InvitationsSection.test.tsx src/features/members/team-route.test.tsx src/lib/api/schemas.ts
git commit -m "feat(equipo): filtro de estado de invitaciones en la URL"
```

---

### Task 3: Prueba de permisos de `read_only`

**Files:**
- Modify: `src/test/fixtures.ts` (junto a `agentMeFixture`, línea 256)
- Test: `src/features/members/team-route.test.tsx`

**Interfaces:**
- Consumes: `backend()` con `seen.members` y `seen.invitations`.
- Produces: `export function readOnlyMeFixture(): MeResponse`, construido con `agencyMe('read_only', { 'agency.read': 'agency', 'property.read': 'network' })`.

- [ ] **Step 1: Agregar el fixture y los tests**

- `read_only no ve «Equipo» en el menú`: `mountApp('/')`; esperar el enlace `es.nav.home` (prueba que el menú ya se pintó) y luego `queryByRole('link', { name: es.nav.team })` no está.
- `it.each(['/equipo', '/equipo?tab=invitaciones'])` `read_only en %s ve «sin permiso» y no pide datos`: `es.states.forbiddenTitle` visible; no existen las tabs de `es.team.tabs` ni el botón `es.invitations.invite.action`; `seen.members === 0`; `seen.invitations === 0`.

- [ ] **Step 2: Ejecutar**

Run: `npm test -- src/features/members/team-route.test.tsx`
Expected: PASS a la primera (es comportamiento existente sin cubrir). Si alguno falla, es un fallo real de permisos: detenerse y reportarlo antes de tocar código.

- [ ] **Step 3: Commit**

```bash
git add src/test/fixtures.ts src/features/members/team-route.test.tsx
git commit -m "test(equipo): read_only no accede a Equipo"
```

---

### Task 4: Accesibilidad de invitaciones

**Files:**
- Create: `src/features/invitations/a11y.test.tsx`

**Interfaces:**
- Consumes: `?tab=invitaciones` (Task 2), `brokerMeFixture`, `invitationFixture`, `BROKER_AGENCY_ID`, `mountApp`. Patrón a seguir: `src/features/members/a11y.test.tsx`.

- [ ] **Step 1: Escribir los tests**, montando `/equipo?tab=invitaciones`

- `la sección es una región con filtro, tabla y botones con nombre`: región `es.invitations.title`; combobox `es.invitations.filterLabel`; tabla `es.invitations.caption` con 6 `columnheader`; todo botón de la tabla tiene nombre accesible no vacío; un solo heading de nivel 1.
- `invitar: título, campos con etiqueta y foco de vuelta al cerrar`: diálogo con nombre `es.invitations.invite.title`; textboxes `invite.email` e `invite.fullName`; combobox `invite.role`; clic en `invite.cancel`; `waitFor` a que el botón que abrió tenga el foco.
- `cancelar invitación: título y foco de vuelta al cerrar`: abrir con `es.invitations.cancelFor('nuevo@demo.test')`; diálogo con nombre `es.invitations.cancelConfirmTitle`; clic en `es.invitations.keep`; `waitFor` a que el botón que abrió tenga el foco.

- [ ] **Step 2: Ejecutar**

Run: `npm test -- src/features/invitations/a11y.test.tsx`
Expected: PASS. Si uno falla por un defecto real de accesibilidad, corregirlo en el componente de `features/invitations` que corresponda e incluirlo en el commit.

- [ ] **Step 3: Commit**

```bash
git add src/features/invitations/a11y.test.tsx
git commit -m "test(invitaciones): accesibilidad de la sección y sus diálogos"
```

---

### Task 5: Verificación y cierre

**Files:**
- Modify: `docs/plan-front-mvp.md` (sección Seguimiento, `- [ ] Fase 3: equipo`)

- [ ] **Step 1: Suite completa**

Run: `npm run lint && npm run format:check && npm run typecheck && npm test`
Expected: todo en verde, más de 975 tests, 0 fallos.

- [ ] **Step 2: Revisión responsive**

Con `npm run dev`, a 390 px y 1280 px: diálogo de renuncia (menú y `/inmobiliaria-inactiva`) y `/equipo?tab=invitaciones`. Requiere backend y sesión; si no están disponibles, reportarlo como **no verificado**, no darlo por hecho.

- [ ] **Step 3: Marcar la fase y commit**

Cambiar a `- [x] Fase 3: equipo`.

```bash
git add docs/plan-front-mvp.md
git commit -m "docs(plan): fase 3 completada"
```

- [ ] **Step 4: Resumen para el usuario**

Qué cambió, qué quedó pendiente (los «Pendientes detectados» de la spec) y cómo probar a mano con cada rol:

| Rol | Qué probar |
|---|---|
| broker | Ve Equipo; filtra invitaciones por Vencidas y recarga (se conserva); al renunciar siendo el único broker ve `last_broker` |
| agent, assistant | No ven Equipo; `/equipo` da «sin permiso»; renuncian escribiendo `RENUNCIAR` |
| read_only | Igual que agent |
| admin, compliance | Sin Equipo y sin «Dejar la inmobiliaria»; miembros en el detalle de agencia igual que antes |

Sin push ni PR hasta que el usuario lo pida.
