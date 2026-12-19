# Fase 6: ciclo de vida y encargos en la ficha — diseño

Rama: `feat/front-fase-6-ciclo-vida-encargos` (desde `feat/front-fase-5-inmuebles-edicion`). Criterios: `docs/plan-front-mvp.md`, fase 6.

## Intención

Que una agencia (y el admin del MLS) pueda mover un inmueble por su ciclo de vida y gestionar sus encargos desde la ficha, sin salir de ella. Todo se decide con lo que el servidor devuelve (`allowedActions`, presencia del dato), nunca por rol ni por `agencyId`.

## Alcance

Entra:
- Panel de ciclo de vida: publicar, pausar, reanudar, reservar, anular reserva y cerrar.
- Pestaña «Encargos»: vincular, prorrogar, terminar y editar condiciones privadas.
- Confirmaciones, invalidación de queries, errores en español, tests por rol y a11y.

No entra (anti-objetivos):
- Operación `lease`: el front usa `ENABLED_OPERATIONS = ['sale']`; todas las acciones envían `operation: "sale"` y leen `allowedActions.<acción>.sale`.
- Calcular en el cliente qué falta para publicar (duplicaría reglas del backend).
- Cambios en otros módulos (agencias, moderación).

## Hallazgos del contrato (a «Pendientes detectados»)

1. `publicationGaps` no existe en `openapi.json`: `POST /publish` devuelve `204` y no documenta error con faltantes. «Publicar» muestra el error del servidor (vía `ApiError`) al fallar. Pedir al backend el cuerpo con faltantes.
2. No hay directorio de agencias para roles sin `agency.list`: el cierre exige `collaboratorAgencyId`. Pedir un endpoint de directorio.
3. No hay `allowedActions.extend` por encargo (solo `terminate` y `updatePrivateTerms`). Pedirlo.
4. `ClosePropertyBody.collaboratorAgencyId` es obligatorio: no hay forma de cerrar sin colaboradora. Confirmar con backend si debe ser opcional.

## Decisiones (del usuario)

- **Publicar:** sin cálculo local; error del servidor al fallar.
- **Colaboradora al cerrar:** selector con búsqueda sobre `useAgencyDirectory` (ya existe, solo agencias `active`) cuando el usuario tiene `agency.list`. Sin ese permiso, el formulario de cierre queda deshabilitado con un aviso que explica por qué.
- **Prorrogar:** visible si el encargo está `active` y `mine` (booleano del servidor, no `agencyId`). Un 403 se muestra en español.
- **Confirmaciones:** fuerte (texto con la consecuencia) para cerrar y terminar encargo; simple para pausar, reservar y anular reserva; ninguna para publicar, reanudar, prorrogar y editar condiciones. Se reutiliza `ReviewDialog`.
- **Ubicación:** panel de ciclo de vida dentro de `PropertySummaryPanel` (columna lateral; arriba en móvil). Encargos en una pestaña nueva «Encargos» con diálogos por acción; sin rutas nuevas.
- **Vincular:** tipo, fechas, instrucciones de visita y notas. Las condiciones privadas se editan en un diálogo aparte, visible con `allowedActions.updatePrivateTerms`. Campos vacíos se envían como `null`; precios con el campo de dinero de la fase 5.
- **Enfoque A:** hooks por acción sobre un helper común de mutación (patrón de `usePricingMutations`). Descartado el ejecutor genérico: cada acción tiene reglas propias.

## Decisiones mías (revisar)

- La sección de encargos que hoy está en `PropertyDetailsTab` (tabla de solo lectura) pasa a la pestaña «Encargos»; `DETAIL_TABS` gana `mandates`.
- Invalidación: tras cualquier transición o cambio de encargo se invalida `propertyKeys.all` (detalle, listas y «Mis inmuebles»). El historial viene en el detalle.
- Las acciones que el panel implementa dejan de salir como «próximamente» en `PropertySummaryPanel` (`publish`, `suspend`, `resume`, `reserve`, `cancelReservation`, `close`, `linkMandate`); `moderate` sigue como estaba.
- Prorrogar: el diálogo pide solo `endDate`, que debe ser posterior a la actual (validación local, la regla real es del servidor).
- Terminar: `POST /terminate` sin cuerpo, visible con `mandate.allowedActions.terminate` (incluye al admin del MLS).
- El cuerpo de errores 409/422 se muestra con el mensaje de `ApiError`; no se interpretan códigos nuevos.

## Piezas

- `api/properties-api.ts`: `publish|suspend|resume|reserve|cancelReservation(id, operation)`, `close(id, body)`, `linkMandate(id, body)`, `extendMandate(id, endDate)`, `terminateMandate(id)`, `updatePrivateTerms(id, body)`. Tipos y esquemas solo de `@/lib/api/schemas` (`TransitionBody`, `ClosePropertyBody`, `LinkMandateBody`, `ExtendMandateBody`, `PrivateTermsBody`).
- `hooks/useLifecycleActions.ts`, `hooks/useMandateMutations.ts`, y un helper compartido que invalida y traduce errores.
- `components/lifecycle/`: `LifecyclePanel`, `CloseDialog`.
- `components/mandates/`: `MandatesTab`, `MandateCard`, `LinkMandateDialog`, `ExtendMandateDialog`, `PrivateTermsDialog`.
- `lib/i18n/es.ts`: textos; fechas y números con `me.config.locale`.
- `docs/plan-front-mvp.md`: «Pendientes detectados en la fase 6» con los hallazgos.

## Estados y permisos

- Cada botón aparece solo si `allowedActions` lo permite; sin ninguna acción permitida el panel no muestra botones.
- Las condiciones privadas se muestran solo si llegan en la respuesta (riesgo F-4). Que lleguen a quien no debería es un problema del backend: se avisa, no se oculta en el cliente.
- Durante la mutación el botón queda deshabilitado; errores en `ApiError` en español, sin cerrar el diálogo.
- Responsive: diálogos con scroll en móvil; tarjetas de encargo apiladas.

## Tests

- Por acción: caso feliz (cuerpo y `operation: "sale"` enviados, queries invalidadas), error del servidor y confirmación (cancelar no llama al servidor).
- Por rol: agencia propietaria, agencia sin acciones, agencia con encargo ajeno (`mine: false`) y admin del MLS (termina cualquier encargo, no ve «Prorrogar» ajeno). El rol sin acción no ve el botón.
- Privacidad: condiciones privadas ausentes en la respuesta → no se muestran ni su botón; presentes pero sin `updatePrivateTerms` → solo lectura.
- Cierre sin `agency.list`: formulario deshabilitado con aviso.
- `a11y.test.tsx`: panel, pestaña y cada diálogo (jest-axe, foco al abrir y al cerrar).

## Lo que queda al constructor

Nombres exactos de textos, orden de los botones, y el diseño interno de los diálogos, siguiendo los patrones de la fase 5.
