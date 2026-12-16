# Pedido al backend: histórico para "Mis inmuebles" (fase 4)

**Estado:** **enviado el 2026-12-16** a la sesión `backend` (los dos pedidos, en un solo mensaje). Pendiente de respuesta.

## Decisión

"Mis inmuebles" tendrá dos pestañas:

- **Vigentes:** se construye ya, con el filtro `agencyId` actual de `GET /v1/properties`.
- **Histórico:** se conecta cuando el backend entregue este cambio y se sincronice el contrato.

## Mensaje para el backend

Soporte de histórico en el listado de inmuebles para la vista "Mis inmuebles" (fase 4 del front).

Hoy `GET /v1/properties?agencyId=` solo devuelve inmuebles con un encargo de esa inmobiliaria activo y vigente hoy (`search-properties.ts`), así que una casa ya vendida o un local con encargo vencido no aparecen en la cartera. Se necesita:

1. Un filtro para traer los inmuebles en los que mi inmobiliaria tiene o tuvo un encargo, separando vigentes de histórico.
2. La inmobiliaria se toma de la sesión, no de un id en la URL: nadie debe poder pedir el histórico de otra.
3. Los mismos filtros, orden y paginación por cursor del listado actual.
4. Definir y documentar qué puede seguir viendo una inmobiliaria de una ficha que ya no gestiona, en el listado y en `GET /v1/properties/:id`. Por ejemplo, si otra inmobiliaria tomó el inmueble después, no debería ver los datos nuevos de esa otra. Respetar `addressVisibility` (R-03).
5. Tests, actualizar el OpenAPI y avisar al front con el commit para sincronizar el contrato.

---

## Segundo pedido en el mismo envío: no reportar fichas propias

**Decisión:** "Reportar ficha" solo existe en fichas de otras inmobiliarias. El front esconde el botón (`can('property_report.create')` y ningún encargo con `mine` y `active`), y el backend debe bloquearlo.

Mensaje para el backend:

`POST /v1/properties/:id/reports` hoy permite reportar un inmueble de la propia inmobiliaria (`create-property-report.use-case.ts` solo comprueba que sea visible). Se necesita:

1. Rechazar el reporte cuando la inmobiliaria de quien reporta tiene un encargo vigente sobre `propertyId`, con un código de error propio (análogo a `own_property_request` de las solicitudes entre agentes, p. ej. `own_property_report`).
2. La regla aplica a `propertyId`, no a `relatedPropertyId`: reportar la ficha de otro como duplicado de una propia debe seguir funcionando.
3. Tests, código nuevo en el OpenAPI y aviso al front con el commit.
4. Si es posible, exponer `allowedActions.report` en la ficha, para que el front no tenga que deducir cuándo mostrar el botón.
