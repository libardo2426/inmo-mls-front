# Fase 3: equipo de la inmobiliaria (cierre de huecos)

Cambio pequeño. Estado: **aprobado** (2026-12-15).

## Intención
La mayor parte de la fase 3 de `docs/plan-front-mvp.md` ya se entregó en la F4b (`2026-11-02-fase-04b-equipo-inmobiliaria-design.md`). Esta fase cierra los cuatro huecos que quedan, sin rehacer lo que funciona.

**R-11:** `GET /v1/agencies/{agencyId}/members` devuelve `{ items, nextCursor }` (`limit` 10/25/50, `cursor`, `role`, `search`). `useMembers` ya pagina por cursor: no hay que adaptar nada.

## Objetivos
1. Renunciar exige confirmación fuerte: escribir `RENUNCIAR`.
2. El filtro de estado de invitaciones vive en la URL.
3. Queda probado que `read_only` no ve Equipo (hoy solo se prueba `agent`).
4. `features/invitations` tiene su `a11y.test.tsx`.

## Fuera de alcance
Buscador, filtro por rol, página `/perfil`, cambios en invitar, reenviar, cancelar, cambiar rol o terminar.

## Enfoques
- **A (elegido):** extender lo existente. El campo va en `LeaveAgencyDialog`; la ruta lee `?estado=` y lo pasa por props. Menos código, sigue el ADR-0001 y el patrón de `/agencias`.
- **B:** `ConfirmByTextDialog` compartido. Reutilizable, pero hoy tendría un solo uso.
- **C:** `InvitationsSection` lee la URL. Ruta más delgada, pero ata la feature a `/equipo`.

## Plan

| Área | Cambio |
|---|---|
| Rutas | Ninguna nueva. `src/routes/_protegido/equipo.tsx` agrega `estado` a su `searchSchema` y lo conserva al cambiar de pestaña. |
| Pantallas | Sin pantallas nuevas. |
| Componentes | `LeaveAgencyDialog`: `Input` + `Label` de shadcn; el botón se habilita con la palabra correcta. Aplica en el menú de usuario y en `/inmobiliaria-inactiva`. `InvitationsSection`: recibe `status` y `onStatusChange` en lugar de `useState`. |
| Hooks de TanStack Query | Sin cambios (`useInvitations` ya incluye `status` en la query key). |
| Catálogo de permisos | Sin cambios. Se mantienen `assertCan(member.invite, agency)` y `visibleNavigation()`. |
| Textos | Etiqueta, ayuda y palabra de confirmación en `lib/i18n/es.ts`. |

## Tests
- `LeaveAgencyDialog`: deshabilitado vacío y con otra palabra; habilitado con `RENUNCIAR`; Enter sin la palabra no envía; `last_broker` se sigue mostrando. Ajustar los tests existentes de menú y de inmobiliaria inactiva.
- `/equipo`: `?estado=expired` pide `status=expired`; cambiar el filtro escribe la URL; valor inválido cae en `pending`; cambiar de pestaña conserva el filtro.
- Permisos: `read_only` no ve «Equipo» en el menú, ve `ForbiddenState` por URL, no ve acciones y no se piden miembros ni invitaciones. Fixture en `src/test/`.
- `features/invitations/a11y.test.tsx`: sección con tabla y filtro con nombre, diálogo de invitar y de cancelar con título, etiquetas y devolución del foco.

## Decisiones menores (mías, corrígelas si quieres)
- La palabra se compara sin espacios alrededor y sin distinguir mayúsculas (en móvil el teclado las cambia).
- El parámetro se llama `estado`, como `tab=invitaciones` ya está en español; sus valores son los del contrato (`pending`, `expired`, `accepted`, `cancelled`).
- Rama: `feat/front-fase-3-equipo`. `pnpm-lock.yaml` ya estaba modificado y no entra en esta fase.

## Pendientes detectados (no se tocan)
- `docs/backend/contexto-para-frontend.md` dice que members es «sin paginar»; contradice el contrato. `docs/cobertura-front.md` repite lo mismo.
- `ChangeRoleDialog`, `InviteMemberDialog` e `InvitationsSection` usan `NativeSelect`; revisar contra la regla de controles shadcn.
- `InviteMemberDialog` valida el correo con una regex y longitudes escritas a mano.
- Miembros e invitaciones no exponen `search` ni `role`, que el contrato ya soporta.

## Cierre
`lint`, `typecheck` y tests en verde, revisión en móvil y escritorio, y guía de prueba manual por rol.
