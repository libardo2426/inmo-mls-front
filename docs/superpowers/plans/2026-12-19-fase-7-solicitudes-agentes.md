# Fase 7: solicitudes entre agentes — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Solicitar información o visita desde la ficha y atender Recibidas/Enviadas en `/solicitudes`.

**Architecture:** Módulo nuevo `src/features/agent-requests` (API sobre `HttpClient`, claves, hooks de TanStack Query, componentes) y una ruta `/_protegido/solicitudes.tsx` con pestañas y filtros en search params, como `/equipo`. La ficha solo monta el diálogo.

**Tech Stack:** React, TanStack Router y Query, Zod generado (`@/lib/api/schemas`), shadcn/ui, Vitest + Testing Library + MSW + jest-axe.

**Spec:** `docs/superpowers/specs/2026-12-19-fase-7-solicitudes-agentes-design.md` (worktree `../inmo-mls-front-fase-7`, rama `feat/front-fase-7-solicitudes`). Al empezar, este plan se copia a `docs/superpowers/plans/2026-12-19-fase-7-solicitudes-agentes.md`.

## Global Constraints

- Tipos y esquemas solo desde `@/lib/api/schemas` (re-exportando `zCreateAgentRequestBody`, `zAnswerAgentRequestBody`, `zAgentRequestResponse`, `zAgentRequestPageResponse`); nada a mano.
- Nunca comparar roles; `can()` porque no hay `allowedActions` de solicitudes.
- Textos en `es.agentRequests` (`lib/i18n/es.ts`); fechas con `useFormatDate` (`me.config.locale`).
- Mensajes 1–2000 caracteres (recortados); `proposedVisitAt` solo en `visit`, futura, ISO con zona.
- Datos falsos solo en `src/test/` (fixtures nuevas `agentRequestFixture`, `agentRequestPageFixture`).
- Único cambio fuera del módulo: `PropertyDetailScreen.tsx`, `navigation.ts`, `es.ts`, `schemas.ts`, `fixtures.ts`, `plan-front-mvp.md`.
- Cada tarea termina con `pnpm test <ruta>` en verde y commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- 409 `invalid_request_transition` al responder algo que otro ya cerró: mensaje en español y la lista se refresca (test en Task 5).
- `datetime-local` vacío o en el pasado: no se envía `proposedVisitAt` vacío; pasado bloquea el envío localmente (Task 6).
- URL manipulada (`bandeja=enviadas` sin `read_sent`, `estado=xyz`): cae a la pestaña permitida y al estado por defecto (Task 2 y 4).
- Cambio de tipo Visita → Información con fecha escrita: la fecha no viaja (Task 6).
- 429 al responder: espera con cuenta atrás de `ActionDialog`, botón deshabilitado (Task 5).

---

### Task 1: Contrato, API y claves

**Files:** Modify `src/lib/api/schemas.ts`, `src/test/fixtures.ts`. Create `src/features/agent-requests/api/agent-requests-api.ts`, `api/keys.ts`, `api/agent-requests-api.test.ts`, `hooks/useAgentRequestsApi.ts`.

**Produces:** `AgentRequest`, `AgentRequestPage`, `CreateAgentRequestBody`, `AgentRequestStatus` (tipos inferidos); `type Inbox = 'received' | 'sent'`; `createAgentRequestsApi(http): { list(inbox, { status?, cursor?, limit?, signal? }): Promise<AgentRequestPage>; create(body): Promise<AgentRequest>; answer(id, response: string): Promise<AgentRequest>; close(id): Promise<AgentRequest> }`; `agentRequestKeys = { all: ['agent-requests'], list: (inbox, status, cursor) => [...] }`; `useAgentRequestsApi()`.

- [ ] Test: `list('received', { status: 'new' })` hace `GET /v1/agent-requests/received?status=new` y parsea la página; `list('sent')` sin `status`; `create` envía el cuerpo tal cual; `answer` envía `{ response }` a `/{id}/answer`; `close` hace `POST /{id}/close` sin cuerpo; respuesta inválida rechaza (parseo estricto).
- [ ] Correr y ver fallar; implementar siguiendo `properties-api.ts`; correr y ver pasar; commit `feat(solicitudes): api y esquemas del contrato`.

### Task 2: Reglas, URL y mensajes de error

**Files:** Create `request-rules.ts`, `search.ts`, `messages.ts` (+ `.test.ts` de cada uno) en `src/features/agent-requests/`. Modify `src/lib/i18n/es.ts` (`es.agentRequests.errors`).

**Produces:** `canRequestProperty(me, property: PropertyDetail): boolean`; `rowActions(me, inbox, request): { answer: boolean; close: boolean }`; `availableInboxes(me): Inbox[]`; `agentRequestsSearchSchema` (`bandeja: 'recibidas'|'enviadas'` catch `recibidas`, `estado?: 'new'|'answered'|'closed'|'todas'` catch undefined, `cursor?: string`); `effectiveStatus(bandeja, estado): AgentRequestStatus | undefined` (recibidas→`new`, enviadas→`undefined`, `todas`→`undefined`); `agentRequestErrorText(error, waitingSeconds?): string`.

- [ ] Tests `canRequestProperty`: falso sin `agent_request.create`; falso con `status` `draft`/`closed`; falso con encargo `mine && active`; verdadero con `active` y `reserved` sin encargo propio.
- [ ] Tests `rowActions`: recibida `new` con `handle_received` → `{answer:true, close:true}`; `answered` → solo cerrar; `closed` → nada; sin permiso (read_only) → nada; enviada con `close_sent` → solo cerrar; enviada sin `close_sent` → nada.
- [ ] Tests `availableInboxes`: read_only → ambas; sesión sin `read_sent` → solo `received`.
- [ ] Tests URL: valores por defecto, `estado=xyz` → undefined, `effectiveStatus` por bandeja.
- [ ] Tests errores: un texto distinto para `own_property_request`, `property_not_requestable`, `duplicate_open_request`, `invalid_proposed_visit`, `invalid_request_message`, `not_request_requester`, `invalid_request_transition`, `agent_request_not_found`; 403, 422, 429 (con segundos), red y genérico.
- [ ] Fallar, implementar (patrón `properties/messages.ts`, decide por `code`/estado), pasar, commit `feat(solicitudes): reglas, url y errores`.

### Task 3: Hooks de consulta y mutación

**Files:** Create `hooks/useAgentRequests.ts`, `hooks/useAgentRequestMutations.ts`, `hooks/useAgentRequestMutations.test.tsx`.

**Produces:** `useAgentRequests(inbox, { status?, cursor? })` (query con `agentRequestKeys.list`); `useCreateAgentRequest()`, `useAnswerAgentRequest()` (`{ id, response }`), `useCloseAgentRequest()` (`id`); las tres invalidan `agentRequestKeys.all` al terminar con éxito; answer y close también invalidan en error 409.

- [ ] Test: tras `answer` con éxito se vuelve a pedir la lista; tras 409 también; tras 422 no.
- [ ] Fallar, implementar, pasar, commit `feat(solicitudes): hooks de query`.

### Task 4: Ruta `/solicitudes`, tabla y menú

**Files:** Create `src/routes/_protegido/solicitudes.tsx`, `components/AgentRequestsTable.tsx`, `components/AgentRequestStatusBadge.tsx`, `screens/AgentRequestsScreen.tsx`, `screens/AgentRequestsScreen.test.tsx`. Modify `src/config/navigation.ts` (+ test), `es.ts`.

**Consumes:** Task 1–3. `CursorPagination` desde `@/features/properties/components/CursorPagination`; `DataTable`, `PageHeader`, `Tabs`.

- [ ] Tests pantalla: carga (skeleton), vacío «Nuevas» en Recibidas, error con reintentar; cambiar pestaña escribe `bandeja` y borra `cursor`; cambiar estado escribe `estado` y borra `cursor`; «Siguiente» escribe `cursor`; la fila enlaza a `/inmuebles/$propertyId` con `propertyUniqueIdentifier`; fecha propuesta con locale de `me`.
- [ ] Tests permisos de ruta: admin y compliance ven `ForbiddenState`; sesión sin inmobiliaria → `ForbiddenState`; `bandeja=enviadas` sin `read_sent` muestra Recibidas.
- [ ] Test navegación: ítem «Solicitudes» visible para broker, agent, read_only; oculto para admin/compliance.
- [ ] `beforeLoad`: inmobiliaria y (`read_received` o `read_sent`) con `minScope` mínimo, si no `PermissionDeniedError`. Columnas secundarias `hidden md:table-cell`.
- [ ] Fallar, implementar, pasar, commit `feat(solicitudes): bandejas recibidas y enviadas`.

### Task 5: Responder y cerrar desde la lista

**Files:** Create `components/AnswerRequestDialog.tsx`, `components/CloseRequestDialog.tsx`, `components/request-actions.test.tsx`. Modify `AgentRequestsTable.tsx`.

**Consumes:** `rowActions`, `useAnswerAgentRequest`, `useCloseAgentRequest`, `agentRequestErrorText`, `ActionDialog`.

- [ ] Tests: Responder muestra el mensaje original, tipo y fecha propuesta, envía `{ response }` recortado, cierra y refresca; vacío o >2000 bloquea; Cerrar pide confirmación y cancelar no llama al servidor; 409 muestra el texto y refresca; 429 deshabilita con cuenta atrás.
- [ ] Tests por rol: read_only no ve botones en ninguna bandeja; agent ve Responder en recibida `new` y Cerrar en su enviada; ninguno ve acciones en `closed`.
- [ ] Fallar, implementar (`ActionDialog` con `text` para responder; sin `text` y `destructive` para cerrar), pasar, commit `feat(solicitudes): responder y cerrar`.

### Task 6: Solicitar desde la ficha

**Files:** Create `components/RequestPropertyDialog.tsx`, `components/RequestPropertyDialog.test.tsx`, `visit-date.ts` (+ test). Modify `src/features/properties/screens/PropertyDetailScreen.tsx` (junto a `ReportPropertyDialog`), `PropertyDetailScreen.test.tsx`.

**Produces:** `toProposedVisitAt(local: string, now: Date): string | null | 'past'` (vacío → `null`; pasado → `'past'`; si no, ISO con zona).

- [ ] Tests `visit-date`: vacío → null; pasado → 'past'; futuro → ISO que `Date.parse` devuelve al mismo instante.
- [ ] Tests diálogo: Información envía `{ propertyId, kind: 'information', message }` sin `proposedVisitAt`; Visita con fecha la envía; cambiar a Información la descarta; fecha pasada muestra error y no envía; éxito cierra y muestra enlace a `/solicitudes?bandeja=enviadas`; `duplicate_open_request` muestra el texto con el mismo enlace.
- [ ] Tests ficha: el botón aparece solo cuando `canRequestProperty` es verdadero (read_only no; encargo propio no; `draft` no).
- [ ] Fallar, implementar (`Select` de shadcn para tipo, `Input type="datetime-local"` con `min`), pasar, commit `feat(solicitudes): solicitar desde la ficha`.

### Task 7: Accesibilidad, pendientes y verificación

**Files:** Create `src/features/agent-requests/a11y.test.tsx`. Modify `docs/plan-front-mvp.md` (fase 7 marcada y «Pendientes detectados en la fase 7»).

- [ ] a11y: pantalla con filas, diálogos de solicitar, responder y cerrar sin violaciones de jest-axe; el foco entra al diálogo y vuelve al botón al cerrar.
- [ ] Pendientes: `allowedActions.requestInfo` en el detalle; conteo de nuevas; nombres y contacto de la otra parte; `allowedActions` por solicitud; mover `CursorPagination` a `components/shared`.
- [ ] `pnpm lint && pnpm typecheck && pnpm test` en verde; revisar móvil (375 px) y escritorio con `pnpm dev`.
- [ ] Commit `docs: pendientes de la fase 7` y resumen final con cómo probar con broker, agent, read_only y admin.
