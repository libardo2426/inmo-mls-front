# Fase 7: solicitudes entre agentes — diseño

Rama: `feat/front-fase-7-solicitudes` (desde `master`, en el worktree `../inmo-mls-front-fase-7` porque la fase 6 sigue en curso en el checkout principal). Criterios: `docs/plan-front-mvp.md`, fase 7.

## Intención

Que un agente pueda pedir información o una visita sobre un inmueble de otra inmobiliaria sin salir de la ficha, y que cada inmobiliaria atienda las solicitudes que recibe y siga las que envió desde una sola pantalla. El servidor decide; el front solo ofrece lo que el permiso y los datos de la respuesta permiten.

## Alcance

Entra:
- Botón y diálogo «Solicitar información o visita» en la ficha.
- Ruta `/solicitudes` con pestañas Recibidas y Enviadas, filtro de estado y paginación por cursor en la URL.
- Responder y cerrar desde la lista, con diálogos.
- Ítem de menú, errores en español, tests de permisos por rol y `a11y.test.tsx` del módulo.

No entra (anti-objetivos):
- Contador de solicitudes nuevas en el menú (no hay endpoint de conteo; ver Pendientes).
- Mostrar a la otra parte (inmobiliaria o agente): la respuesta solo trae IDs.
- Pantalla de detalle por solicitud (no hay `GET /v1/agent-requests/{id}`).
- Cambios en otros módulos salvo montar el botón en la ficha y el ítem del menú.

## Contrato (5 rutas)

- `POST /v1/agent-requests` — `CreateAgentRequestBody { propertyId, kind: information|visit, message (1–2000), proposedVisitAt? }` → `AgentRequestResponse`.
- `GET /v1/agent-requests/received` y `/sent` — `limit`, `cursor`, `status: new|answered|closed` → `AgentRequestPageResponse { items, nextCursor }`.
- `POST /v1/agent-requests/{id}/answer` — `{ response (1–2000) }` → `AgentRequestResponse`.
- `POST /v1/agent-requests/{id}/close` — sin cuerpo → `AgentRequestResponse`.

Reglas del backend (de `innmo-mls`, `libs/domains/agent-requests`):
- Se puede solicitar solo si el inmueble está `active` o `reserved` y la inmobiliaria editora no es la propia (`property_not_requestable`, `own_property_request`). Una solicitud abierta por inmueble (`duplicate_open_request`).
- `proposedVisitAt` es opcional, solo para `visit`, y debe ser futura (`invalid_proposed_visit`).
- Responder: solo la inmobiliaria destino, solo desde `new`, una vez.
- Cerrar: cualquiera de los dos lados, desde `new` o `answered`; `closed` es final. Del lado que envía, con alcance `own` solo quien la creó (`not_request_requester`).

Permisos por rol (role-map del backend):

| Rol | create | read_sent | close_sent | read_received | handle_received |
|---|---|---|---|---|---|
| broker, assistant | own | agency | agency | agency | agency |
| agent | own | own | own | agency | agency |
| read_only | — | agency | — | agency | — |
| admin, compliance | — | — | — | — | — |

## Decisiones (del usuario)

1. **Botón en la ficha:** el detalle no trae `allowedActions` para solicitar. Se muestra si `can(me, 'agent_request.create')`, el inmueble está `active` o `reserved` y la inmobiliaria no tiene un encargo vigente sobre él (`mandates.some(m => m.mine && m.active)` es falso), igual que «Reportar ficha». Se pide al backend `allowedActions.requestInfo`.
2. **Responder y cerrar:** un diálogo por acción. Responder muestra el mensaje original completo (tipo, fecha propuesta) y un campo de texto de hasta 2000 caracteres. Cerrar pide confirmación porque es definitivo. Se reutiliza `ActionDialog` (texto obligatorio para responder; confirmación simple y `destructive` para cerrar).
3. **Fecha de visita:** selector de tipo (Información / Visita). Con Visita aparece `Input type="datetime-local"` de shadcn, opcional, con `min` = ahora. Se envía en ISO con zona y se muestra con `me.config.locale`.
4. **Contador en el menú:** no en esta fase. Recibidas abre filtrada en «Nuevas». Pendiente para el backend: endpoint o campo de conteo.
5. **La otra parte:** no se muestra. Pendiente (no bloqueante) para el backend: nombre y contacto de la inmobiliaria y del agente solicitante, y de quien respondió.
6. **Enfoque 1:** módulo `src/features/agent-requests` y una sola ruta con pestañas por search params, como `/equipo`.

## Decisiones mías (revisar)

- **URL:** `/solicitudes?bandeja=recibidas|enviadas&estado=new|answered|closed|todas&cursor=…`. Por defecto: `bandeja=recibidas`; `estado` = `new` en Recibidas y `todas` en Enviadas. Al cambiar de bandeja o de estado se borra `cursor`. `todas` no se envía al servidor.
- **Acceso a la ruta:** `beforeLoad` exige membresía con inmobiliaria y `can(me, 'agent_request.read_received')` o `can(me, 'agent_request.read_sent')`. Cada pestaña se muestra solo si la sesión tiene su permiso; si la de la URL no está permitida, se usa la otra.
- **Menú:** ítem «Solicitudes» con `permission: 'agent_request.read_received'`, `minScope: 'agency'`, `requiresAgency: true` (hoy todo rol con una bandeja tiene ambas).
- **Acciones por fila** (no hay `allowedActions` en la solicitud: `can()` más estado):
  - Recibidas: «Responder» si `handle_received` y `status = new`; «Cerrar» si `handle_received` y `status ≠ closed`.
  - Enviadas: «Cerrar» si `close_sent` y `status ≠ closed`. Con alcance `own` no se filtra por usuario en el cliente (la lista ya es solo la propia); un 403 `not_request_requester` se muestra en español.
- **Fila:** referencia del inmueble (enlace a la ficha), tipo, mensaje (recortado a 2 líneas, completo en el diálogo), respuesta si existe, fecha propuesta, estado (badge) y fecha de creación. Se usa `DataTable` (que ya trae carga, vacío y error); en móvil se ocultan columnas secundarias con `className` (`hidden md:table-cell`) y el mensaje queda en la primera columna junto a la referencia.
- **Tras crear:** se cierra el diálogo con un aviso de éxito y un enlace a Enviadas. `duplicate_open_request` explica que ya hay una abierta, con el mismo enlace.
- **Caché:** claves `agentRequestKeys.list(bandeja, estado, cursor)`. Responder, cerrar y crear invalidan `agentRequestKeys.all`.
- **Paginación:** se reutiliza `CursorPagination` importándolo desde `features/properties` (moverlo a `components/shared` toca otro módulo; queda en Pendientes).
- **Esquemas:** `CreateAgentRequestBody`, `AnswerAgentRequestBody`, `AgentRequestResponse` y `AgentRequestPageResponse` se exportan desde la fachada `@/lib/api/schemas`; nada escrito a mano.

## Errores (`agentRequestErrorText`, decide por `code` y estado)

`own_property_request`, `property_not_requestable`, `duplicate_open_request`, `invalid_proposed_visit`, `invalid_request_message`, `not_request_requester`, `invalid_request_transition` (409: ya cambió de estado; se refresca la lista), `agent_request_not_found` (404), `insufficient_role`/403 genérico, 422 genérico, 429 con espera (la que ya ofrece `ActionDialog`), red y genérico. 401 lo maneja el cliente HTTP como en el resto.

## Estados de pantalla

Carga (skeleton de tabla), vacío por bandeja y estado («No hay solicitudes nuevas»), error con reintentar, y sin permiso (`ForbiddenState` desde `beforeLoad`). Durante una mutación el botón queda deshabilitado y el error se muestra dentro del diálogo sin cerrarlo.

## Piezas

- `src/features/agent-requests/api/agent-requests-api.ts`, `api/keys.ts`.
- `hooks/`: `useAgentRequests(bandeja, filtros)`, `useCreateAgentRequest`, `useAnswerAgentRequest`, `useCloseAgentRequest`.
- `components/`: `RequestPropertyDialog`, `AgentRequestsTable`, `AnswerRequestDialog`, `CloseRequestDialog`, `AgentRequestStatusBadge`.
- `request-rules.ts` (`canRequestProperty`, acciones por fila), `search.ts` (esquema de la URL), `messages.ts`.
- `src/routes/_protegido/solicitudes.tsx`.
- Ficha: montar el botón en `PropertyDetailScreen` (único cambio en `features/properties`).
- `src/config/navigation.ts`: ítem nuevo. `lib/i18n/es.ts`: textos (`es.agentRequests`).
- `docs/plan-front-mvp.md`: «Pendientes detectados en la fase 7».

## Tests

- Unitarios: `canRequestProperty` (sin permiso, estado no solicitable, encargo propio vigente, caso válido), acciones por fila por rol y estado, esquema de la URL (valores por defecto e inválidos), `agentRequestErrorText` por código, conversión de la fecha a ISO.
- API: rutas, cuerpos y parseo con los esquemas del contrato.
- Pantalla: crear (cuerpo enviado; sin fecha en `information`), responder y cerrar (cancelar no llama al servidor), filtros y cursor en la URL, estados de carga, vacío y error.
- Permisos: `read_only` ve ambas bandejas y ninguna acción ni el botón de la ficha; `agent` responde recibidas y cierra sus enviadas; `admin`/`compliance` ven `ForbiddenState` y no ven el ítem de menú.
- `a11y.test.tsx`: lista, diálogo de solicitar, responder y cerrar (jest-axe, foco al abrir y cerrar).

## Lo que queda al constructor

Textos exactos, columnas visibles en móvil, orden de los botones, y el diseño interno de los diálogos siguiendo los patrones de las fases 5 y 6.
