# Plan de implementación del frontend del MVP del MLS

**Punto de partida:** el backend del MVP está implementado. El front solo cubre autenticación, el shell y la revisión de inmobiliarias por el MLS (7 de 76 rutas). Este plan lleva el front hasta cerrar el flujo central del MLS para todos los roles.

**Stack:** Vite + React 19 + TanStack Router y Query + Tailwind 4 + shadcn/ui + Zod 4, con tipos y Zod generados por `@hey-api/openapi-ts` desde `docs/backend/openapi.json`.

## Cómo usar este plan con Claude Code

1. Guarda este archivo en el repositorio del front como `docs/plan-front-mvp.md`, junto con el análisis del front (`docs/analisis-frontend.md`).
2. Trabaja **una fase por sesión**, en una rama propia (`feat/front-fase-1-panel-mls`, etc.).
3. Cada prompt pide primero un plan. **Revísalo antes de aprobarlo.**
4. No avances hasta cumplir los criterios de aceptación y pasar lint, typecheck, tests y a11y.
5. Marca la casilla en la sección de seguimiento del final.

### Reglas comunes (agrégalas a tu `CLAUDE.md` del front)

```
Reglas del frontend para cualquier cambio:
- Antes de escribir código, entra en plan mode y propón: rutas, pantallas, componentes, hooks de TanStack Query, cambios en el catálogo de permisos y tests. Espera mi aprobación.
- Tipos y validación de respuestas: usa SIEMPRE el código generado desde docs/backend/openapi.json (vía la fachada lib/api). Nunca escribas a mano un tipo que el contrato ya tiene. Si falta un endpoint en el contrato, detente y avísame.
- Permisos: protege rutas con assertCan() en beforeLoad y el menú con visibleNavigation(). Nunca compares roles. Para acciones sobre un recurso, usa allowedActions que devuelve el servidor cuando exista; can() solo cuando no exista.
- Ocultar no es seguridad: muestra solo lo que el servidor devuelve. No ocultes en el cliente datos sensibles que llegan en la respuesta; si un dato no debería verse, avísame porque es un problema del backend.
- Errores: maneja los códigos del backend a través de ApiError (401, 403 por código, 409, 422, 429) con mensajes en español. Cada pantalla tiene estados de carga, vacío, error y sin permiso.
- Componentes de shadcn/ui (nada de controles nativos sin estilo). Reutiliza DataTable, ReviewDialog y los estados comunes existentes.
- Textos en lib/i18n/es.ts. Fechas y números con me.config.locale, nunca con un locale fijo.
- Filtros y paginación en la URL (search params de TanStack Router), con paginación por cursor.
- Diseño responsive: comprueba móvil y escritorio.
- Tests: unitarios, a11y.test.tsx por módulo y pruebas de permisos (el rol sin permiso ve ForbiddenState y no ve las acciones).
- Sin datos falsos fuera de src/test/.
- No modifiques módulos fuera del alcance de la fase; anota lo que veas en "Pendientes detectados".
- Al terminar: lint, typecheck y tests, y un resumen de qué cambió, qué quedó pendiente y cómo probarlo a mano con cada rol.
```

---

## Prerrequisitos del backend

Estas tareas son del **repositorio del backend** y destrabán fases del front. Conviene resolverlas en paralelo:

| # | Tarea en el backend | Destraba |
|---|---|---|
| B-a | Exponer un `/me` en admin.api para `platform_operator` (B-14/B-18) | Fase 9 (consola de plataforma) |
| B-b | R-03: no enviar la dirección exacta en la ficha cuando `addressVisibility` lo restringe | Fase 4 (ficha) |
| B-c | R-02: RLS en las tablas hijas del inmueble | Fase 4 en adelante |
| B-d | R-11: decidir la paginación de members (arreglo o página) | Fase 3 (miembros) |
| B-e | (Opcional) `allowedActions` también para inmobiliarias | Mejora la fase 1 (riesgo F-2) |

---

## Fase 0: cimientos (contrato, permisos y alcance)

**Objetivo:** dejar el front listo para construir sobre el backend actual. Corresponde a las recomendaciones 1, 2 y 5 del análisis.

**Criterios de aceptación:**
- `docs/backend/openapi.json` copiado del backend actual (commit `44e87fc` o posterior) y código regenerado.
- Los tests existentes pasan; si alguna respuesta de `/me`, `/agencies` o territory cambió, se corrigen las pantallas afectadas (riesgo F-1).
- `lib/permissions/catalog.ts` y su prueba incluyen todos los permisos nuevos: `property.*` (read_unpublished, publish, close, moderate), `agent_request.*`, `property_report.*`, `moderation.read/decide`, `agency.suspend/reactivate`, `mls_staff.*` y `tenant_summary.read`.
- CI compara el contrato de la copia con el del backend real, o al menos hay un script `npm run sync-contract` documentado.
- Manejo global del 403 `agency_not_active` (riesgo F-5).
- Fechas con `me.config.locale` (no `'es-CO'` fijo).
- `PUBLIC_PATHS` derivado del router, no escrito a mano.
- Exportaciones sin uso eliminadas (p. ej. `PropertyDetailResponse` si sigue sin uso tras planear la fase 4).
- La spec del roadmap del front (`docs/superpowers/specs/2026-10-31-roadmap-frontend-design.md`) está actualizada: broker, assistant, agent y read_only pasan a estar **dentro** del alcance, con el orden de este plan.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 0) y docs/analisis-frontend.md.
1. Copia el openapi.json del backend actual (te indico la ruta: [RUTA AL BACKEND]/openapi.json) a docs/backend/openapi.json, regenera con openapi-ts y ejecuta todos los tests. Reporta qué cambió en los esquemas de /me, /agencies y territory y corrige lo que se rompa.
2. Actualiza lib/permissions/catalog.ts y su prueba con todos los permisos del backend actual.
3. Agrega un script para sincronizar el contrato y un chequeo en CI que falle si la copia difiere del backend (o propón la mejor alternativa si el backend no es accesible desde CI).
4. Maneja globalmente el 403 agency_not_active en session/handlers.ts con una pantalla de estado de la inmobiliaria (pendiente, devuelta, rechazada, suspendida) en lugar de errores sueltos.
5. Ajustes: fechas con me.config.locale, PUBLIC_PATHS derivado del router y exportaciones sin uso eliminadas.
6. Actualiza la spec del roadmap del front: quita a broker, assistant, agent y read_only de "Non-goals" y refleja el orden de fases de docs/plan-front-mvp.md.
Primero el plan, espera mi aprobación.
```

---

## Fase 1: panel del MLS completo (admin y compliance)

**Depende de:** fase 0.
**Por qué primero:** el backend está listo, reutiliza componentes existentes y completa la experiencia del único rol que ya usa el front.

**Criterios de aceptación:**
- En `/agencias/$id`: suspender y reactivar (con motivo y confirmación, 2FA según el backend) y la lista de miembros de la inmobiliaria.
- Panel de métricas en el Inicio del personal del MLS (`GET /v1/moderation/metrics`).
- Cola de moderación: reportes y duplicados con resolver, descartar y confirmar.
- Suspender y levantar la suspensión de una ficha (`mls-suspension`).
- compliance ve todo en solo lectura, sin acciones.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 1) y la sección de moderación y de inmobiliarias de docs/backend/openapi.json.
1. En /agencias/$agencyId agrega Suspender y Reactivar (POST /v1/agencies/:id/suspend|reactivate) reutilizando ReviewDialog (motivo y confirmación), y una pestaña o sección con los miembros (GET /v1/agencies/:agencyId/members).
2. Inicio del personal del MLS: panel de métricas con GET /v1/moderation/metrics.
3. Nueva ruta de moderación: cola de reportes y duplicados con DataTable, filtros en la URL y las acciones de resolver, descartar y confirmar.
4. Suspender y levantar la suspensión de una ficha (POST y DELETE mls-suspension), accesible desde la cola.
5. Permisos con el catálogo nuevo; compliance solo lee. Tests de permisos y a11y.
Primero el plan, espera mi aprobación.
```

---

## Fase 2: alta de la inmobiliaria (onboarding)

**Depende de:** fase 0.
**Objetivo:** que un usuario sin membresía pueda registrar su inmobiliaria o aceptar una invitación, en lugar de quedar atrapado en `/sin-acceso`.

**Criterios de aceptación:**
- `/sin-acceso` ofrece dos caminos: **registrar mi inmobiliaria** o **tengo una invitación**.
- Registro (`POST /v1/agencies`) con NIT y sede principal; validación en el formulario con el Zod generado cuando aplique.
- Pantalla de estado de la solicitud; si fue devuelta, corregir (`PATCH`) y reenviar (`resubmit`).
- Aceptar invitación: `preview` y `accept`, con el aviso si el correo de la sesión no coincide.
- Una vez aprobada, el broker entra a su portal.
- (Pendiente de producto) registro de cuenta (sign-up): decidir si se habilita en esta fase.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 2).
1. Rediseña /sin-acceso (NoAccessPage.tsx) con dos caminos: registrar mi inmobiliaria y aceptar una invitación.
2. Registro de inmobiliaria con POST /v1/agencies (NIT, sede principal y municipio con el selector territorial existente).
3. Pantalla de estado de la solicitud (pendiente, devuelta con motivo, rechazada, aprobada). Si está devuelta: editar con PATCH /v1/agencies/:id y reenviar con resubmit.
4. Aceptar invitación: ruta pública o protegida que lea el token de la URL, llame a POST /v1/invitations/preview y luego a accept; maneja el caso de correo distinto.
5. Tras aprobar o aceptar, invalida /me y redirige al portal.
6. Pregúntame antes si hace falta una pantalla de registro de cuenta (sign-up).
Primero el plan, espera mi aprobación.
```

---

## Fase 3: equipo de la inmobiliaria (miembros e invitaciones)

**Depende de:** fase 2 y del prerrequisito B-d.

**Criterios de aceptación:**
- Pantalla Equipo para el broker: miembros, roles e invitaciones pendientes.
- Invitar por correo con rol, reenviar y cancelar invitaciones.
- Cambiar rol y terminar a un miembro (con confirmación).
- Cualquier miembro puede renunciar (`POST /v1/members/me/leave`) desde su perfil.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 3). Confirma primero en el contrato si GET /v1/agencies/:agencyId/members devuelve un arreglo o una página (R-11) y adapta la paginación.
1. Ruta Equipo (solo con member.invite o el permiso equivalente): lista de miembros e invitaciones pendientes.
2. Invitar (correo y rol invitable), reenviar y cancelar con las 4 rutas de invitations.
3. Cambiar rol (PATCH /v1/members/:id/role) y terminar (POST /v1/members/:id/terminate) con confirmación.
4. Renunciar desde el perfil del usuario, con confirmación fuerte.
5. Tests de permisos: agent y read_only no ven Equipo.
Primero el plan, espera mi aprobación.
```

---

## Fase 4: inmuebles en lectura (búsqueda y ficha)

**Depende de:** fase 0 y de los prerrequisitos B-b y B-c.
**Objetivo:** la base del MLS: buscar inmuebles de la red y ver su ficha. Corresponde a la recomendación 4 del análisis.

**Criterios de aceptación:**
- Listado con filtros en la URL: texto (`q`), tipo, operación, territorio, rangos de precio, área, habitaciones y baños, orden y cursor.
- Ficha: datos, atributos por tipo, fotos, precio por operación, **comisión ofrecida**, badge de estado e inmobiliaria editora.
- La ficha muestra solo lo que devuelve el servidor (riesgo F-3) y decide sus acciones con `allowedActions` (riesgo F-4).
- Vista "Mis inmuebles" de la propia inmobiliaria, con borradores visibles solo si el servidor los devuelve.
- Sin mapa todavía (fase 8).

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 4) y la sección de properties de docs/backend/openapi.json.
1. Ruta de búsqueda de inmuebles con todos los filtros del endpoint de listado en search params (q, tipo, operación, territorio, rangos, orden y cursor). Componentes de shadcn y diseño responsive con tarjetas o tabla.
2. Ficha del inmueble: datos, atributos según la definición del tipo, galería de fotos, precios por operación, comisión ofrecida, badge de estado e inmobiliaria editora.
3. No ocultes datos en el cliente: muestra solo lo que llega. Las acciones disponibles salen de allowedActions; en esta fase solo muéstralas deshabilitadas o como enlaces a las fases siguientes.
4. Vista "Mis inmuebles" (filtro por la propia inmobiliaria).
5. Tests de permisos, estados vacío y error, y a11y.
Primero el plan, espera mi aprobación.
```

---

## Fase 5: alta y edición de inmuebles

**Depende de:** fase 4.

**Criterios de aceptación:**
- Formulario dinámico según `property-types/:code/definitions`.
- Aviso de duplicado (dirección o cercanía) antes de guardar, sin bloquear.
- Precio por operación y comisión ofrecida (% o valor).
- Fotos y documentos: subida con URL prefirmada (ticket y confirmación) y polling del procesamiento; reordenar y borrar; visibilidad de los documentos.
- Edición limitada a lo que permita `allowedActions` (el agent solo lo suyo).

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 5).
1. Formulario de alta y edición generado a partir de property-types/:code/definitions, con validación del Zod generado y mensajes en español. Divídelo en pasos si es largo.
2. Antes de guardar, muestra el aviso de duplicado que devuelve el backend, sin bloquear.
3. Precios por operación (PUT list-prices) y comisión ofrecida (offered-commissions).
4. Multimedia y documentos: flujo de ticket → subida directa a la URL prefirmada → confirmación → polling hasta que el worker procese la imagen. Reordenar (drag and drop accesible) y borrar. Visibilidad de documentos (agency / property_agencies).
5. Las acciones disponibles salen de allowedActions.
6. Tests del formulario dinámico, de la subida (con mocks solo en src/test/) y a11y.
Primero el plan, espera mi aprobación.
```

---

## Fase 6: ciclo de vida y encargos en la ficha

**Depende de:** fase 5.

**Criterios de aceptación:**
- Publicar, mostrando lo que falta según `publicationGaps`.
- Pausar, reanudar, reservar, anular reserva y cerrar (precio, fecha e inmobiliaria colaboradora).
- Encargos: vincular, prorrogar, terminar y editar condiciones privadas.
- Las condiciones privadas se muestran solo si llegan en la respuesta y se editan solo con `allowedActions.updatePrivateTerms` (riesgo F-4).
- El admin del MLS puede terminar cualquier encargo.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 6).
1. En la ficha, un panel de acciones de ciclo de vida según allowedActions: publish (si hay publicationGaps, muestra la lista de lo que falta con enlaces a cada campo), suspend, resume, reserve, cancel-reservation y close (formulario con precio, fecha e inmobiliaria colaboradora).
2. Sección de encargos: vincular, prorrogar (extend), terminar y editar condiciones privadas (private-terms). Nunca decidas la visibilidad por agencyId: usa la presencia del dato y allowedActions.updatePrivateTerms.
3. Confirmaciones para acciones irreversibles e invalidación de las queries afectadas.
4. Tests de cada acción por rol y a11y.
Primero el plan, espera mi aprobación.
```

---

## Fase 7: solicitudes entre agentes

**Depende de:** fase 4.

**Criterios de aceptación:**
- Botón "Solicitar información o visita" en la ficha de inmuebles de otras inmobiliarias.
- Bandejas Recibidas y Enviadas, con responder y cerrar desde la lista (no hay detalle por id).
- read_only solo lee.
- Contador de solicitudes nuevas en el menú (opcional).

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 7) y las 5 rutas de agent requests en el contrato.
1. En la ficha (solo si allowedActions lo permite): botón y diálogo para solicitar información o visita, con mensaje.
2. Ruta Solicitudes con pestañas Recibidas y Enviadas, filtros por estado en la URL, y acciones de responder y cerrar en la misma lista (no hay endpoint de detalle).
3. read_only sin acciones. Tests de permisos y a11y.
Primero el plan, espera mi aprobación.
```

---

## Fase 8: búsqueda con mapa

**Depende de:** fase 4.

**Criterios de aceptación:**
- Mapa sincronizado con el listado: buscar en el área visible (`bbox`) o en un radio (`near`).
- Los filtros y el área quedan en la URL.
- Librería de mapas elegida y justificada (p. ej. MapLibre con teselas abiertas) teniendo en cuenta el costo; la integración `maps` del backend no está conectada.
- Accesible por teclado y con alternativa en lista.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 8).
1. Propón 2 o 3 librerías de mapas con costo, licencia y peso en el bundle, y recomienda una. Espera mi elección antes de instalar.
2. Vista de mapa junto al listado de la fase 4: buscar en el área visible (bbox) y alrededor de un punto (near), con agrupación de marcadores.
3. Sincroniza área y filtros en la URL. Carga diferida del mapa para no afectar la carga inicial.
4. Accesibilidad: el listado sigue siendo la alternativa principal.
Primero el plan, espera mi aprobación.
```

---

## Fase 9: consola de plataforma (Super Admin)

**Depende de:** fase 0 y del prerrequisito B-a.

**Criterios de aceptación:**
- El front reconoce al `platform_operator` (host `platform`) y lo lleva a su consola, no a `/sin-acceso`.
- Resumen por país (`/v1/admin/tenants/summary`).
- Configuración del país: ver la versión actual y publicar una nueva con control de versión (manejo del 409).
- Personal del MLS: listar, invitar, cancelar invitaciones y dar de baja.

**Prompt para Claude Code:**
```
Lee docs/plan-front-mvp.md (fase 9). Confirma que el backend ya expone /me en admin.api; si no, detente y avísame.
1. Usa el host 'platform' del cliente HTTP. Ajusta la sesión y las guardas para reconocer al platform_operator y llevarlo a su consola.
2. Resumen por país.
3. Configuración: ver la versión vigente y publicar una nueva (PUT config), con manejo del 409 por versión y 2FA.
4. Personal del MLS: listar staff, invitar, cancelar invitaciones y dar de baja.
5. Tests de permisos: ningún rol de país entra a la consola.
Primero el plan, espera mi aprobación.
```

---

## Seguimiento

- [ ] Prerrequisitos del backend: B-a · B-b · B-c · B-d · B-e (opcional)
- [ ] Fase 0: contrato, permisos y alcance
- [ ] Fase 1: panel del MLS
- [ ] Fase 2: alta de la inmobiliaria
- [x] Fase 3: equipo
- [ ] Fase 4: búsqueda y ficha
- [ ] Fase 5: alta y edición de inmuebles
- [x] Fase 6: ciclo de vida y encargos
- [x] Fase 7: solicitudes entre agentes
- [x] Fase 8: mapa
- [ ] Fase 9: consola de plataforma

### Pendientes detectados en la fase 4

- **Bloquean el despliegue:** R-03 (la ficha recibe dirección y coordenadas exactas) y la respuesta del backend sobre `memberNotes` y `visitInstructions` de encargos de otras inmobiliarias. La ficha muestra todo lo que llega.
- Pestaña "Histórico" de Mis inmuebles: espera el filtro del backend.
- "Reportar ficha" se decide en el front con el permiso y los encargos propios vigentes hasta que exista `allowedActions.report` y el backend bloquee `own_property_report`.
- El historial trae `agencyId` sin nombre: sin `agency.list`, una inmobiliaria que ya no figura en la ficha sale como "Agencia no disponible". Convendría que el backend envíe el nombre.
- Algunos tests de pantalla fallan por timeout cuando la máquina está cargada (`asyncUtilTimeout` de 5 s), también en módulos fuera de esta fase.

### Pendientes detectados en la fase 5

- **Duplicados solo después de guardar:** el contrato no tiene un pre-chequeo; `POST /v1/properties` devuelve `possibleDuplicates` y el aviso (no bloqueante) se muestra en la edición, tras crear. Un chequeo previo necesita un endpoint nuevo.
- **`/media` y `complete` sin esquema de respuesta:** el polling se hace sobre el detalle tipado (`media.pending[]`). Conviene que el backend documente la respuesta de ambos endpoints.
- **`operations` fijo en `sale`:** `/me` no expone qué operaciones tiene habilitadas la inmobiliaria; el front usa `ENABLED_OPERATIONS = ['sale']` (`src/features/properties/operations.ts`).
- **`PATCH` de `attributes` y `features`:** el front envía el objeto completo; falta confirmar si el backend mezcla o reemplaza.
- **`privateTerms.commission.value` con `kind: amount`:** se trata en unidades mayores; falta confirmar las unidades con el backend.
- **Sin endpoint de nombre por `territorialUnitCode`:** al editar, el municipio se muestra con el código si no se vuelve a elegir.
- **Vulnerabilidad crítica de `vite` en `pnpm audit --prod`** (>=8.3.0 <8.3.7, vía `@tailwindcss/vite`): ya existía antes de esta fase; `ci:verify` falla en el audit hasta actualizar.
- El aviso de datos descartados al cambiar de tipo muestra códigos, no etiquetas.
- La Task 10 de la fase 4 sigue bloqueada por el backend (R-03, filtro Histórico, `allowedActions.report`, `memberNotes`).

### Pendientes detectados en la fase 6

- **Publicar sin lista de faltantes:** `publicationGaps` no existe en `openapi.json`; `POST /publish` devuelve `204` y no documenta un error con los campos que faltan. «Publicar» muestra el error del servidor. Pedir al backend el cuerpo con los faltantes para enlazar cada campo.
- **Sin directorio de agencias para roles sin `agency.list`:** el cierre exige `collaboratorAgencyId` y el selector sale de `GET /v1/agencies`. Sin ese permiso el formulario de cierre queda bloqueado con un aviso. Pedir un endpoint de directorio.
- **Sin `allowedActions.extend` por encargo:** solo hay `terminate` y `updatePrivateTerms`. «Prorrogar» se decide en el front con `active && mine`. Pedir el permiso al backend.
- **`collaboratorAgencyId` obligatorio al cerrar:** no hay forma de cerrar sin colaboradora. Confirmar con el backend si debe ser opcional.
- **Directorio limitado a 100 agencias:** `useAgencyDirectory` pide `limit=100`; con más inmobiliarias activas el selector no las muestra todas.
- **Sin pruebas con `axe`:** el proyecto no tiene `jest-axe`; la accesibilidad se prueba por roles, nombres accesibles y retorno del foco.

### Pendientes detectados en la fase 7

- **Sin `allowedActions.requestInfo` en el detalle:** «Solicitar» se decide con el permiso, el estado del inmueble y que no haya un encargo propio vigente. Pedir el permiso al backend.
- **Sin conteo de solicitudes nuevas:** el menú no muestra un contador. Pedir un endpoint o un campo de conteo.
- **Sin nombres ni contacto de la otra parte:** la respuesta solo trae IDs de inmobiliaria y de usuario.
- **Sin `allowedActions` por solicitud:** responder y cerrar se deciden con `can()` y el estado.
- **`CursorPagination` movido a `components/shared`** (antes en `features/properties`) porque una feature no importa de otra.
- **Ficha y solicitudes:** `PropertyDetailScreen` recibe `renderActions` desde la ruta para montar «Solicitar» sin que `properties` importe de `agent-requests`.
- **Sin pruebas con `axe`:** el proyecto no tiene `jest-axe`; la accesibilidad se prueba por roles, nombres accesibles y retorno del foco.

### Pendientes detectados en la fase 8

- **Endpoint de puntos o agrupación en servidor** (`/v1/properties/map?bbox=…`): el mapa solo muestra la página actual (máx. 100), no todo el área.
- **Mapa en «Mis inmuebles»:** la vista de mapa solo existe en `/inmuebles` (red).
- **CSP:** el proyecto no define una hoy; cuando exista debe permitir `tiles.openfreemap.org` (`connect-src`, `img-src`) y `worker-src blob:`.
- **`config.mapDefaultBounds` en `/v1/me`:** sin él, un listado sin puntos abre la vista mundial con un aviso.
- **Sin `axe`:** el proyecto no tiene `jest-axe`; la accesibilidad se prueba por roles, nombres, foco y teclado.
- **Prueba manual con WebGL real:** el mapa MapLibre no se puede ejercitar en jsdom (se usa un doble); hay que revisar en navegador zona, punto, ubicación denegada y sin WebGL.

### Prompt de revisión al cerrar cada fase

```
Revisa los cambios de esta rama contra main como si fueras otro revisor que no los escribió.
Comprueba: criterios de aceptación de la fase en docs/plan-front-mvp.md; que los tipos salgan del contrato generado; permisos con assertCan, can() y allowedActions (nunca por rol); que no se oculten en el cliente datos que no deberían llegar; estados de carga, vacío, error y sin permiso; i18n y locale; a11y y responsive; tests faltantes.
Lista los problemas por gravedad. No corrijas nada todavía.
```