import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/lib/http';
import { isAlreadyDecided, moderationErrorMessage } from './messages';

const apiError = (
  status: number,
  code: string,
  extra: { requestId?: string; retryAfterSeconds?: number } = {},
) => new ApiError({ status, code, title: 'título del servidor', ...extra });

describe('moderationErrorMessage', () => {
  it.each([
    ['report_already_closed', 'Otra persona ya decidió este caso. Se actualizó la cola.'],
    ['duplicate_already_decided', 'Otra persona ya decidió este caso. Se actualizó la cola.'],
    ['report_not_found', 'Este reporte ya no existe.'],
    ['duplicate_not_found', 'Este posible duplicado ya no existe.'],
    ['invalid_moderation_note', 'La nota no es válida. Escriba entre 1 y 2000 caracteres.'],
    ['property_not_found', 'Este inmueble ya no está disponible.'],
    ['property_mls_suspended', 'Esta ficha ya está suspendida por el MLS. Se actualizó la ficha.'],
    [
      'invalid_status_transition',
      'El estado de la ficha no permite esta acción. Se actualizó la ficha.',
    ],
  ])('%s → texto propio', (code, expected) => {
    expect(moderationErrorMessage(apiError(409, code))).toBe(expected);
  });

  it('403 forbidden dice que falta el permiso y no invita a reintentar', () => {
    expect(moderationErrorMessage(apiError(403, 'forbidden'))).toBe(
      'No tiene permiso para realizar esta acción.',
    );
  });

  it('429 usa los segundos de espera', () => {
    expect(moderationErrorMessage(apiError(429, 'x', { retryAfterSeconds: 12 }))).toContain('12 s');
  });

  it('red caída', () => {
    expect(moderationErrorMessage(new NetworkError(new TypeError('x')))).toBe(
      'No se pudo conectar con el servidor. Revise su conexión.',
    );
  });

  it('código desconocido: genérico con referencia y sin el título del servidor', () => {
    const message = moderationErrorMessage(apiError(500, 'otra', { requestId: 'req-9' }));
    expect(message).toContain('req-9');
    expect(message).not.toContain('título del servidor');
  });
});

describe('isAlreadyDecided', () => {
  it.each(['report_already_closed', 'duplicate_already_decided'])('%s → true', (code) => {
    expect(isAlreadyDecided(apiError(409, code))).toBe(true);
  });
  it('otro código → false', () => {
    expect(isAlreadyDecided(apiError(409, 'conflict'))).toBe(false);
  });
});
