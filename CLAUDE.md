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
