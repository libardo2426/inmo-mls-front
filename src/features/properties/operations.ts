/**
 * Operaciones habilitadas en el país. El contrato no las expone (`MeResponse.config` no trae
 * `operations`): hoy Colombia solo habilita venta y arriendo da 422 `operation_not_enabled`.
 * Deuda anotada en "Pendientes detectados" de la fase 5; cuando el backend las publique, se lee de `/me`.
 */
export const ENABLED_OPERATIONS = ['sale'] as const;
