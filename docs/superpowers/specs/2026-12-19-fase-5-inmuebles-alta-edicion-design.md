# Fase 5: alta y edición de inmuebles

Fecha: 2026-12-19. Estado: **aprobado el 2026-12-19** (el usuario pidió el plan). Rama propuesta: `feat/front-fase-5-inmuebles-edicion` (sale de `feat/front-fase-4-inmuebles` mientras la fase 4 no se fusione).

## Intención

Que una inmobiliaria pueda cargar su cartera en el MLS sin pasar por el backend: registrar un inmueble con su primer encargo, completarlo con fotos, documentos y comisión, y mantenerlo al día. El formulario se adapta al tipo de inmueble según la configuración del país (`definitions`) y el servidor decide qué puede tocar cada quien (`allowedActions`).

## Objetivos, no objetivos y anti-objetivos

- **Sí:**
  - Alta en pasos.
  - Aviso de posibles duplicados.
  - Edición por secciones de datos, precio de lista y comisión ofrecida por operación.
  - Fotos y planos: subida con URL prefirmada, polling del procesamiento, reordenar y borrar.
  - Enlaces de video y recorrido virtual.
  - Documentos: subida, visibilidad y borrado.
- **No:**
  - Publicar, suspender, reservar o cerrar (fase 6).
  - Vincular un encargo a un inmueble existente y editar los términos privados de un encargo ya creado (fase 6).
  - Mapa para elegir coordenadas (fase 8).
  - Pre-chequeo de duplicados antes de guardar: no existe en el backend.
- **Anti-objetivos:**
  - Decidir permisos por rol o con `can()` cuando el servidor da `allowedActions`.
  - Tipar a mano lo que el contrato ya tiene.
  - Ocultar en el cliente datos que llegan.
  - Perder lo escrito por un error de red o al cambiar de paso.

## Restricciones del contrato (leídas de `openapi.json` y `contexto-para-frontend.md`)

- **`POST /v1/properties` crea el inmueble y su primer encargo a la vez.** Exige tipo, municipio (último nivel territorial), dirección, matrícula (`uniqueIdentifier`), `listPriceMinor` y `mandate` (operación, tipo y fechas). El encargo puede llevar `visitInstructions`, `memberNotes` y `privateTerms`.
- **Lo que no va en el alta:**
  - La comisión ofrecida tiene su propio `PUT .../offered-commissions/{operation}`.
  - Fotos y documentos necesitan el id del inmueble.
- **La matrícula no es editable.** `PATCH` (`UpdatePropertyBody`) no incluye `uniqueIdentifier`, precio ni encargo.
- **Cada acción tiene su propio `allowedActions`:**
  - Del inmueble: `update`, `manageMedia`, `manageDocuments`, y `setListPrice` y `setOfferedCommission` por operación (`sale`, `lease`).
  - De cada documento: `allowedActions.remove`.
- **Operaciones habilitadas:** en Colombia hoy solo `sale`; `lease` da 422 `operation_not_enabled`. **El contrato no expone la lista** (`MeResponse.config` no trae `operations`). Decisión: constante `ENABLED_OPERATIONS = ['sale']` en el front, anotada como deuda; en la edición, las filas de precio y comisión además se filtran con `allowedActions`.
- **Duplicados:**
  - `possibleDuplicates` llega en la respuesta del `POST`, sin bloquear.
  - 409 `property_already_registered` trae `details.propertyId`: la matrícula ya existe.
- **Subida de medios y documentos:**
  - Ticket → `PUT` a la `uploadUrl` con exactamente el `content-type` del ticket, sin cookies; la URL vence en 600 s → `complete`.
  - Fotos: JPEG, PNG o WebP, 15 MB como máximo.
  - Documentos: PDF, JPEG o PNG, 20 MB como máximo.
- **Estado del procesamiento:** `media.pending[]` del detalle (`pending`, `processing`, `ready`, `rejected`). Una foto lista sale de `pending` y aparece en `photos` o `floorPlans` con `variants`.
- **Reordenar:** `PUT .../media/order` exige todos los `mediaIds` del `kind`.
- **Dinero:** `amountMinor` es un string de dígitos en unidades menores. La moneda viene de la configuración del país.

## Decisiones tomadas en la conversación

1. **Aviso de duplicado después de crear, sin bloquear.** Es como lo diseñó el backend y no hay pre-chequeo. Queda en "Pendientes detectados" que el criterio original pedía "antes de guardar".
2. **Polling sobre el detalle tipado** (`GET /v1/properties/{id}` → `media.pending`), no sobre `GET .../media`, que no tiene esquema.
   - Cada 2–3 s, solo mientras haya archivos en `pending` o `processing`.
   - Con tope de tiempo y error en español.
   - Pendiente para el backend: documentar el esquema de `/media` y de `POST /media/{id}/complete`.
3. **Reordenar con `@dnd-kit/core` y `@dnd-kit/sortable`:**
   - Ratón, táctil y teclado.
   - Anuncios al lector de pantalla con textos de `es.ts`.
   - Cada foto suma "Mover al inicio" y "Mover al final" para galerías largas.
4. **Formularios con el patrón actual** (`AgencyForm`):
   - Estado en `useReducer` y un modelo puro con `toRegisterBody`, `toUpdateBody` e `invalidFields` por paso.
   - Validación con el Zod generado, más un Zod construido en tiempo de ejecución desde `definitions` para `attributes`.
   - Sin `react-hook-form`.
5. **Enfoque A: un asistente de alta que desemboca en la pantalla de edición.**

## Enfoques considerados

- **A. Asistente de alta + edición por secciones (elegido).**
  - El alta tiene 3 pasos y hace el `POST` al final; luego lleva a la edición del inmueble creado, con el aviso de duplicados.
  - Fotos, documentos y comisión se construyen una sola vez y sirven para alta y edición.
  - Cada sección guarda por separado y depende de su propio `allowedActions`.
- **B. El mismo asistente para alta y edición.** Descartado:
  - Encadena `PATCH` y varios `PUT` en un solo guardar, con fallos parciales difíciles de explicar.
  - Un usuario con permiso solo sobre fotos vería un asistente a medias.
- **C. Crear primero un borrador mínimo.** Imposible: el contrato no permite crear sin encargo ni precio.

## Rutas

| Ruta | Pantalla | Guarda | Search params |
|---|---|---|---|
| `/inmuebles/nuevo` | Asistente de alta | `assertCan('property.create', 'agency')` | `paso` (`ubicacion`, `caracteristicas`, `encargo`) |
| `/inmuebles/$propertyId/editar` | Edición por secciones | `assertCan('property.read', 'network')`; lo que se puede tocar lo dice `allowedActions`. Si todas las acciones de edición vienen en `false` → `ForbiddenState` | `seccion` (`datos`, `precios`, `fotos`, `documentos`), `duplicados` (lista de ids, solo justo después de crear) |

**Entradas a estas pantallas:**
- "Nuevo inmueble" en el menú con `visibleNavigation()` (permiso `property.create`) y como botón en Mis inmuebles.
- "Editar" en la ficha cuando alguna acción de edición venga en `true`.

## Pantallas

**Asistente de alta** (3 pasos, indicador de paso arriba, "Atrás" y "Siguiente"; responsive, una columna en móvil)

1. **Ubicación:**
   - Tipo de inmueble (`GET /property-types`).
   - Matrícula, con la etiqueta del país (`uniqueIdentifierLabel`).
   - Municipio, con el selector compartido de la fase 4.
   - Dirección y visibilidad de la dirección (`exact`, `approximate`, `hidden`).
   - Coordenadas opcionales: latitud y longitud numéricas. El mapa llega en la fase 8.
2. **Características:**
   - Grupos y campos de `definitions` del tipo elegido.
   - Área construida, área del lote y descripción.
   - Características como casillas.
   - Si se cambia el tipo en el paso 1, se descartan los atributos que el nuevo tipo no tiene y se avisa.
3. **Encargo y precio:**
   - Operación (solo las habilitadas), tipo (exclusivo o no exclusivo), fechas de inicio y fin, y precio de lista.
   - Instrucciones de visita y notas para miembros.
   - Términos privados opcionales, plegados: precio neto, precio mínimo, comisión pactada (% o valor) y contacto del propietario.

**Comportamiento del asistente:**
- **Validación:** cada paso valida antes de avanzar, con mensajes por campo y foco en el primer error.
- **Guardar:** en el último paso, "Registrar inmueble" hace el `POST`.
- **409 `property_already_registered`:** el mensaje enlaza a la ficha existente. Vincular un encargo es de la fase 6.
- **422 con `details.issues`:** se marcan los campos y se vuelve al paso del primer error.
- **Salir sin guardar:** se pide confirmación al salir con cambios. El borrador no se guarda en el navegador (decisión del builder: evita datos privados del propietario en `localStorage`).

**Edición por secciones** (pestañas en escritorio, lista de secciones en móvil)

- **Aviso de duplicados:** si la URL trae `duplicados`, aparece una alerta no bloqueante con enlaces a esas fichas y un botón para descartarla.
- **Datos:** los mismos campos de los pasos 1 y 2 menos la matrícula (no editable), con `PATCH`. Se envían solo los campos cambiados. Requiere `update`.
- **Precio y comisión:** por cada operación habilitada en el país:
  - Precio de lista (`PUT list-prices`), si `setListPrice[op]`.
  - Comisión ofrecida, porcentaje o valor fijo (`PUT offered-commissions`), si `setOfferedCommission[op]`.
- **Fotos:**
  - Dos listas, fotos y planos, y el contador `photoRequirement` (actuales frente a mínimo para publicar).
  - Zona de subida múltiple con progreso, estado (subiendo, procesando, lista, rechazada) y reintento por archivo.
  - Reordenar con arrastre o teclado, borrar con confirmación.
  - Enlaces de video y recorrido (`PUT media-links`, `https`, 10 como máximo).
  - Requiere `manageMedia`.
- **Documentos:**
  - Subida con tipo, visibilidad (`agency` o `property_agencies`) y, si es soporte de encargo, el encargo.
  - Lista con descarga (ya existe).
  - Borrar si `documents[].allowedActions.remove`.
  - Requiere `manageDocuments`.
- **Sin permiso:** una sección sin su permiso no muestra controles (ver decisiones tras la revisión).

**Estados:** cada pantalla y sección tiene carga, vacío, error y `ForbiddenState`. Los errores pasan por `ApiError` con mensajes en español para los códigos listados en `contexto-para-frontend.md` §9 y §10.

## Piezas técnicas

- **API** (`features/properties/api`), con tipos y Zod del código generado:
  - `register`, `update`, `setListPrice`, `setOfferedCommission`.
  - `requestMediaUpload`, `completeMedia`, `reorderMedia`, `deleteMedia`, `setMediaLinks`.
  - `requestDocumentUpload`, `completeDocument`, `deleteDocument`.
  - `uploadToPresignedUrl`: `fetch` sin credenciales y con el header del ticket.
- **Hooks de TanStack Query:**
  - Una mutación por endpoint.
  - Invalidar `propertyKeys.detail(id)` al terminar.
  - `useMediaProcessing(id)` usa `refetchInterval` mientras haya pendientes.
- **Modelo puro con tests:**
  - `definitionsToZod`.
  - Valores del formulario ↔ cuerpo.
  - Diferencias para el `PATCH`.
  - Montos de texto a `amountMinor` y de vuelta con el locale.
  - Máquina de estados de una subida: `queued` → `uploading` → `completing` → `processing` → `ready` | `rejected` | `failed`.
- **Textos:** todos en `lib/i18n/es.ts`. Números, fechas y dinero con `me.config.locale` y la moneda del país.
- **Permisos:**
  - No hay permisos nuevos en el catálogo (ya existen `property.create` y `property.update`).
  - `visibleNavigation()` suma "Nuevo inmueble".

## Tests

- **Unitarios del modelo:**
  - `definitionsToZod`: cada tipo de campo, `required`, `min`, `max`, `maxLength` y `options`.
  - Conversión de montos.
  - Diff del `PATCH`.
  - Máquina de subida.
- **Pantallas con MSW** (handlers y fixtures solo en `src/test/`):
  - Asistente completo, paso a paso.
  - 409 y 422 con `issues`.
  - Duplicados.
  - Subida con el `PUT` a la URL prefirmada simulado.
  - Polling hasta `ready` y caso `rejected`.
  - Tope de tiempo.
  - Reordenar con teclado.
  - Borrar.
  - Visibilidad de documentos.
- **Permisos:**
  - Sin `property.create` se ve `ForbiddenState` y no aparece "Nuevo inmueble".
  - Con `allowedActions` en `false` no hay botones de edición.
  - Un agent sobre un inmueble ajeno no ve "Editar" y por URL ve `ForbiddenState`.
- **Accesibilidad:** `a11y.test.tsx` del módulo, con el asistente, la edición, la lista ordenable y los diálogos.

## Pendientes detectados (para anotar en `plan-front-mvp.md`)

- `operations` habilitadas del país no llegan por `/me`: el front fija `sale`.

- El criterio pedía el aviso de duplicado "antes de guardar"; el backend solo lo da después.
- `GET /properties/{id}/media` y `POST /media/{id}/complete` sin esquema en OpenAPI.
- No hay endpoint para obtener el nombre de un `territorialUnitCode` guardado. La edición necesita mostrar el municipio actual: se reutiliza lo que ya hace la fase 4.

## Decisiones del autor del spec tras la revisión (revisables)

- **Leer sin poder editar:**
  - "Editar" en la ficha aparece solo si alguna acción de edición viene en `true`.
  - Entrar por URL a `/editar` sin ninguna acción en `true` muestra `ForbiddenState`.
  - Dentro de la edición, una sección sin su permiso no muestra controles; sus datos ya se ven en la ficha.
  - Reemplaza la frase "un agent sobre un inmueble ajeno ve todo en solo lectura": ese caso ve `ForbiddenState`.
- **`PATCH` de `attributes` y `features`:** el contrato no dice si reemplaza o mezcla. Si cambia cualquiera de los dos, se envía el objeto o la lista completa. Pendiente confirmar con el backend cómo se borra una clave.
- **`privateTerms.commission` con `kind: "amount"`:** `value` se trata como unidades mayores con hasta 4 decimales, según el patrón del contrato y §1.3 de `contexto-para-frontend.md`, que no dice "minor". Pendiente confirmarlo con el backend antes de desplegar.
- **Cambiar el tipo en la edición:**
  - Se permite si `update` es `true`, con el mismo aviso de pérdida de atributos que el asistente.
  - Los 409 y 422 se muestran por `ApiError` sin un manejo especial.

## Lo que queda al builder

- Orden de las tareas y su tamaño.
- Composición exacta de los componentes y nombres de archivos.
- Cadencia exacta del polling (entre 2 y 3 s) y tope de tiempo (sugerido: 2 min por archivo).
- Cuántas subidas en paralelo (sugerido: 3).
