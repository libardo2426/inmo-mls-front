# Cobertura del contrato por el plan del front

Cruza `docs/backend/openapi.json` (81 operaciones HTTP sobre 76 rutas; `/v1/auth/{path}` cuenta 5 métodos) con `docs/plan-front-mvp.md`. Fecha: 2026-12-15.

## Cómo leer la tabla

- **Permiso:** el contrato OpenAPI no declara permisos. Salen de `docs/backend/contexto-para-frontend.md` §8 (leído del backend en `c947947`) y del catálogo `docs/backend/permissions.json`.
  - Sin marca: el permiso está en el documento de contexto.
  - **†** = inferido por el nombre del permiso en el catálogo, porque esa ruta es posterior al documento de contexto. **Confirmar con el backend antes de implementar.**
  - «Cualquier miembro» = cualquier membresía activa. «Sesión» = sesión sin membresía. «Público» = sin sesión.
- **Fase:** la del plan (`F0`–`F9`). **Hecho** = ya existe en el código del front (rutas `agencias`, `equipo`, `inmuebles`, `invitaciones/aceptar`, sesión). Aun así se indica la fase del plan que lo cubre.
- **SIN FASE:** ninguna fase del plan lo cubre. **NO APLICA:** no necesita pantalla (el porqué está en la columna de pantalla).

## Tabla

### Salud, sesión y auth

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| GET | `/health` | Público | NO APLICA | Sonda de liveness de infraestructura (Docker, balanceador). El front no la consume. |
| GET | `/ready` | Público | NO APLICA | Sonda de readiness de infraestructura. Sin pantalla. |
| GET | `/v1/me` | Sesión | F0 (Hecho) | `session/me.ts`; alimenta `PermissionsProvider`, guardas y `visibleNavigation()`. F9 lo reutiliza si B-a lo expone en `admin.api`. |
| GET | `/v1/auth/{path}` | Público/Sesión | NO APLICA | Comodín de Better Auth. El front solo usa rutas concretas (`auth-api.ts`); ningún `GET` genérico necesita pantalla. |
| POST | `/v1/auth/{path}` | Público/Sesión | Hecho (fuera de las fases del plan) | Iniciar sesión, cerrar sesión, 2FA, recuperar y restablecer contraseña (`features/auth`). `sign-up/email` existe en `auth-api.ts`, pero su pantalla está pendiente de decisión de producto (F2, último criterio). |
| PUT | `/v1/auth/{path}` | Sesión | NO APLICA | Comodín de Better Auth; el front no lo usa. |
| PATCH | `/v1/auth/{path}` | Sesión | NO APLICA | Comodín de Better Auth; el front no lo usa. |
| DELETE | `/v1/auth/{path}` | Sesión | NO APLICA | Comodín de Better Auth; el front no lo usa. |
| GET | `/v1/me/tenants` | Sesión | **SIN FASE** | Selector de país. El roadmap lo deja oculto mientras haya un solo país (`co`); ninguna fase del plan lo retoma. |
| GET | `/v1/territory/units/{country}/{level}` | Sesión | F2, F4, F5 (Hecho) | `lib/territory` (selector territorial): sede en el alta de inmobiliaria (F2), filtro de territorio (F4), dirección del inmueble (F5). |

### Plataforma (host `platform`)

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| GET | `/v1/admin/tenants/summary` | `tenant_summary.read` † | F9 | Consola de plataforma: resumen por país. Requiere B-a. |
| GET | `/v1/admin/tenants/{code}/config` | `tenant_config.read` (2FA) | F9 | Configuración del país: versión vigente. |
| PUT | `/v1/admin/tenants/{code}/config` | `tenant_config.publish` (2FA) | F9 | Publicar nueva versión; maneja el 409 por versión. |
| GET | `/v1/admin/tenants/{code}/staff` | `mls_staff.read` † | F9 | Personal del MLS: listado. |
| POST | `/v1/admin/tenants/{code}/staff-invitations` | `mls_staff.invite` † | F9 | Personal del MLS: invitar. |
| DELETE | `/v1/admin/tenants/{code}/staff-invitations/{id}` | `mls_staff.invite` † | F9 | Personal del MLS: cancelar invitación. |
| DELETE | `/v1/admin/tenants/{code}/staff/{memberId}` | `mls_staff.terminate` † | F9 | Personal del MLS: dar de baja (con confirmación). |

### Inmobiliarias

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| POST | `/v1/agencies` | Sesión (sin membresía) | F2 | `/sin-acceso` → formulario «Registrar mi inmobiliaria» (NIT, sede principal). |
| GET | `/v1/agencies` | `agency.list` | F1 (Hecho) | `AgenciesListScreen` (revisión por el MLS). |
| GET | `/v1/agencies/{id}` | Cualquier miembro (la suya; el MLS, cualquiera) | F1, F2 (Hecho en parte) | `AgencyDetailScreen` (MLS) y pantalla de estado de la solicitud (F2: pendiente, devuelta con motivo, rechazada, aprobada). |
| PATCH | `/v1/agencies/{id}` | `agency.update` | F2 | Corregir solicitud devuelta. |
| POST | `/v1/agencies/{id}/resubmit` | `agency.resubmit` | F2 | Botón «Reenviar» tras corregir. |
| POST | `/v1/agencies/{id}/approve` | `agency.approve` (2FA) | F1 (Hecho) | `ReviewDialog` en el detalle. |
| POST | `/v1/agencies/{id}/request-changes` | `agency.request_changes` (2FA) | F1 (Hecho) | `ReviewDialog` con motivo. |
| POST | `/v1/agencies/{id}/reject` | `agency.reject` (2FA) | F1 (Hecho) | `ReviewDialog` con motivo. |
| POST | `/v1/agencies/{id}/suspend` | `agency.suspend` | F1 | Suspender con motivo y confirmación en `/agencias/$id`. |
| POST | `/v1/agencies/{id}/reactivate` | `agency.reactivate` | F1 | Reactivar con confirmación en `/agencias/$id`. |

### Invitaciones y miembros

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| GET | `/v1/agencies/{agencyId}/invitations` | `member.invite` | F3 (Hecho) | Pantalla Equipo: invitaciones pendientes. |
| POST | `/v1/agencies/{agencyId}/invitations` | `member.invite` | F3 (Hecho) | Equipo: diálogo «Invitar» (correo y rol). |
| POST | `/v1/agencies/{agencyId}/invitations/{invitationId}/resend` | `member.invite` | F3 (Hecho) | Equipo: reenviar. |
| POST | `/v1/agencies/{agencyId}/invitations/{invitationId}/cancel` | `member.invite` | F3 (Hecho) | Equipo: cancelar. |
| POST | `/v1/invitations/preview` | Público | F2 (Hecho) | `AcceptInvitationScreen` (`/invitaciones/aceptar`): vista previa con el token. |
| POST | `/v1/invitations/accept` | Sesión (sin membresía) | F2 (Hecho) | `AcceptInvitationScreen`: aceptar; aviso si el correo no coincide. |
| GET | `/v1/agencies/{agencyId}/members` | `member.read` | F1, F3 (Hecho) | F1: sección de miembros en el detalle de agencia (MLS). F3: Equipo del broker. Respuesta sin paginar (B-d). |
| PATCH | `/v1/members/{memberId}/role` | `member.update_role` | F3 (Hecho) | `ChangeRoleDialog`. |
| POST | `/v1/members/{memberId}/terminate` | `member.terminate` o `member.terminate_any` | F3 (Hecho) | `TerminateMemberDialog`. |
| POST | `/v1/members/me/leave` | Cualquier miembro | F3 (Hecho) | `LeaveAgencyDialog` desde el perfil. |

### Inmuebles

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| GET | `/v1/properties` | Cualquier miembro (`property.read`; borradores con `property.read_unpublished`) | F4 (Hecho), F8 | `PropertiesListScreen` con filtros en la URL; «Mis inmuebles» (`agencyId`). F8 agrega `bbox`, `near` y `radiusM`. |
| GET | `/v1/properties/{id}` | Cualquier miembro | F4 (Hecho) | `PropertyDetailScreen`: ficha, comisión ofrecida, `allowedActions`. |
| POST | `/v1/properties` | `property.create` | F5 | Formulario de alta por pasos; aviso de `possibleDuplicates`; ante 409 `property_already_registered`, lleva a vincular encargo (`POST …/mandates`). |
| PATCH | `/v1/properties/{id}` | `property.update` | F5 | Formulario de edición según `allowedActions.update`. |
| GET | `/v1/properties/{id}/media` | Cualquier miembro | F5 | Polling del procesamiento (`pending[]`) en el paso de fotos. |
| PUT | `/v1/properties/{id}/list-prices/{operation}` | `property.update` | F5 | Precio de lista por operación (`setListPrice.*`). |
| PUT | `/v1/properties/{id}/offered-commissions/{operation}` | `property.update` † | F5 | Comisión ofrecida (% o valor). |
| POST | `/v1/properties/{id}/mandates` | `mandate.create` | F6 | Vincular encargo (también destino del 409 del alta, F5). |
| POST | `/v1/properties/{id}/publish` | `property.publish` † | F6 | Publicar; lista `publicationGaps`. |
| POST | `/v1/properties/{id}/suspend` | `property.update` † (a confirmar) | F6 | Pausar (por la inmobiliaria). No confundir con `mls-suspension`. |
| POST | `/v1/properties/{id}/resume` | `property.update` † (a confirmar) | F6 | Reanudar. |
| POST | `/v1/properties/{id}/reserve` | `property.update` † (a confirmar) | F6 | Reservar. |
| POST | `/v1/properties/{id}/cancel-reservation` | `property.update` † (a confirmar) | F6 | Anular reserva. |
| POST | `/v1/properties/{id}/close` | `property.close` † | F6 | Cerrar (precio, fecha, inmobiliaria colaboradora). |
| POST | `/v1/properties/{id}/mls-suspension` | `property.moderate` † | F1 | Suspender ficha desde la cola de moderación. |
| DELETE | `/v1/properties/{id}/mls-suspension` | `property.moderate` † | F1 | Levantar la suspensión. |
| GET | `/v1/property-types` | Cualquier miembro | F4, F5 | Filtro de tipo en el listado (F4) y selector del alta (F5). |
| GET | `/v1/property-types/{code}/definitions` | Cualquier miembro | F4, F5 | F4: atributos por tipo en la ficha. F5: formulario dinámico. |

### Encargos

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| PATCH | `/v1/mandates/{id}/private-terms` | `mandate.update` | F6 | Editar condiciones privadas (solo con `allowedActions.updatePrivateTerms`). |
| POST | `/v1/mandates/{id}/extend` | `mandate.update` † | F6 | Prorrogar. |
| POST | `/v1/mandates/{id}/terminate` | `mandate.terminate` o `mandate.terminate_any` | F6 | Terminar; el admin del MLS termina cualquiera. |

### Multimedia y documentos

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| POST | `/v1/properties/{id}/media/uploads` | `media.manage` | F5 | Ticket de subida (foto o plano). |
| POST | `/v1/media/{id}/complete` | `media.manage` | F5 | Confirmar subida; inicia el polling. |
| PUT | `/v1/properties/{id}/media/order` | `media.manage` | F5 | Reordenar con arrastrar accesible. |
| DELETE | `/v1/media/{id}` | `media.manage` | F5 | Borrar con confirmación. |
| PUT | `/v1/properties/{id}/media-links` | `media.manage` | F5 | Enlaces de video y recorrido virtual (solo `https`, máx. 10). El plan no los nombra, pero caen en «fotos y documentos». |
| POST | `/v1/properties/{id}/documents/uploads` | `document.manage` | F5 | Ticket de subida de documento (tipo, visibilidad). |
| POST | `/v1/documents/{id}/complete` | `document.manage` | F5 | Confirmar subida. |
| GET | `/v1/documents/{id}/download` | Cualquier miembro con visibilidad (`document.read_support` para el MLS) | F5 | Abrir la URL firmada (vence en 300 s) desde la ficha; no se guarda. |
| DELETE | `/v1/documents/{id}` | `document.manage` | F5 | Borrar (según `allowedActions.remove`). |

### Solicitudes entre agentes

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| POST | `/v1/agent-requests` | `agent_request.create` † | F7 | Diálogo «Solicitar información o visita» en la ficha. |
| GET | `/v1/agent-requests/received` | `agent_request.read_received` † | F7 | Pestaña Recibidas. |
| GET | `/v1/agent-requests/sent` | `agent_request.read_sent` † | F7 | Pestaña Enviadas. |
| POST | `/v1/agent-requests/{id}/answer` | `agent_request.handle_received` † | F7 | Responder desde la lista. |
| POST | `/v1/agent-requests/{id}/close` | `agent_request.close_sent` † | F7 | Cerrar desde la lista (quien la envió). |

### Moderación

| Método | Ruta | Permiso | Fase | Pantalla o componente previsto |
|---|---|---|---|---|
| GET | `/v1/moderation/queue` | `moderation.read` † | F1 | Ruta de moderación: `DataTable` con filtros `kind` y `state` en la URL. |
| GET | `/v1/moderation/metrics` | `moderation.read` † | F1 | Panel de métricas en el Inicio del personal del MLS. |
| POST | `/v1/moderation/reports/{id}/resolve` | `moderation.decide` † | F1 | Resolver reporte. |
| POST | `/v1/moderation/reports/{id}/dismiss` | `moderation.decide` † | F1 | Descartar reporte. |
| POST | `/v1/moderation/duplicates/{id}/confirm` | `moderation.decide` † | F1 | Confirmar duplicado. |
| POST | `/v1/moderation/duplicates/{id}/dismiss` | `moderation.decide` † | F1 | Descartar duplicado. |
| POST | `/v1/moderation/duplicates` | `moderation.decide` † | **SIN FASE** | Marcar manualmente un par de inmuebles como posible duplicado. F1 solo menciona resolver, descartar y confirmar sobre lo que ya está en la cola. |
| POST | `/v1/properties/{id}/reports` | `property_report.create` † | **SIN FASE** | «Reportar este inmueble» desde la ficha. Es el origen de los reportes que F1 atiende, pero ninguna fase construye el botón. |
| GET | `/v1/property-reports/sent` | `property_report.read_sent` † | **SIN FASE** | «Mis reportes enviados». Ninguna fase lo menciona. |

## Resumen

| Estado | Operaciones |
|---|---|
| Cubiertas por una fase del plan (incluye las ya hechas) | 71 |
| SIN FASE | 4 |
| NO APLICA | 6 (`/health`, `/ready` y 4 métodos comodín de `/v1/auth/{path}`) |
| Total | 81 |

## SIN FASE, resumen y propuesta

| Operación | Qué falta | Propuesta |
|---|---|---|
| `POST /v1/properties/{id}/reports` | Botón y diálogo «Reportar» en la ficha | Añadir a F7 (junto a las solicitudes entre agentes) o a F4 como acción de la ficha. |
| `GET /v1/property-reports/sent` | Bandeja de reportes enviados | Misma fase que el punto anterior, como pestaña. |
| `POST /v1/moderation/duplicates` | Marcar duplicado a mano | Añadir a F1 si el negocio lo pide. De lo contrario, declararlo fuera de alcance. |
| `GET /v1/me/tenants` | Selector de país | Mantener diferido hasta que haya más de un país. Dejarlo escrito en «Fuera del alcance por ahora». |

## Observaciones

1. **La sección «Fuera del alcance por ahora» no existe en `docs/plan-front-mvp.md`.** Para clasificar usé lo que el repo sí declara como fuera de alcance, en `docs/superpowers/specs/2026-10-31-roadmap-frontend-design.md` (Non-goals):
   - Portal público o de cliente final. No hay operaciones del contrato afectadas.
   - Crear o aprovisionar países desde la UI. Es solo CLI; tampoco hay operaciones afectadas.
   - Registro de cuenta (sign-up) desde la UI. Queda pendiente de producto en F2; el endpoint existe dentro de `/v1/auth/{path}`.

   Conviene añadir esa sección al plan, con `/v1/me/tenants` y, si se decide, el marcado manual de duplicados.
2. **El plan está desactualizado respecto del código.** Las casillas del seguimiento están sin marcar, pero ya existen en el front la revisión de agencias, el equipo y las invitaciones (F2 aceptar invitación y F3 completas), y el listado y la ficha de inmuebles (F4). La numeración de fases del plan no coincide con la de `docs/superpowers/plans/` (por ejemplo, «fase 05a inmuebles lectura»). Conviene reconciliar antes de planificar F1.
3. **Permisos marcados †:** 29 de las 81 operaciones. Son las rutas posteriores a `c947947` (publicación, ciclo de vida, solicitudes, moderación, reportes, personal del MLS, resumen). `permissions.json` solo da los nombres, no el mapa ruta → permiso. Habrá que confirmarlo con el backend o con el controlador antes de proteger cada ruta con `assertCan()`.
4. **Ciclo de vida del inmueble (`suspend`, `resume`, `reserve`, `cancel-reservation`):** el catálogo no tiene permisos propios (solo `property.publish` y `property.close`). Probablemente usan `property.update`; confirmar. Si no, la decisión de mostrar cada botón debe salir solo de `allowedActions`, como pide F6.
5. **`GET /v1/properties` ya expone `bbox`, `near`, `radiusM`, `priceMin/Max`, `builtAreaMin/Max`, `landAreaMin/Max`, `bedroomsMin/Max`, `bathroomsMin/Max`, `q`, `operation` y `sort`.** F4 los cubre salvo `bbox`, `near` y `radiusM`, que son de F8.
6. El prerrequisito B-a (`/me` en `admin.api`) no es una operación distinta del contrato: se resolvería con `GET /v1/me` en el host `platform`.
