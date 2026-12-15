import { describe, expect, it } from 'vitest';
import { diffContract, extractUserPermissions, readBackend } from './contract.ts';

const CATALOG = `
export const PERMISSIONS = {
  'property.read': read(['network']),
  /** comentario */
  'property.moderate': networkAdmin('write'),
  'agency.list': write(['agency']),
  'media.process': system,
} as const;`;

describe('extractUserPermissions', () => {
  it('extrae solo los permisos de usuario, ordenados', () => {
    expect(extractUserPermissions(CATALOG)).toEqual([
      'agency.list',
      'property.moderate',
      'property.read',
    ]);
  });

  it('falla con una fábrica desconocida nombrando la entrada', () => {
    expect(() => extractUserPermissions(`'x.y': otro(['agency']),`)).toThrow(/x\.y.*otro/);
  });

  it('falla si no encuentra ninguna entrada', () => {
    expect(() => extractUserPermissions('export const PERMISSIONS = {}')).toThrow(
      /ninguna entrada/i,
    );
  });
});

describe('diffContract', () => {
  it('lista solo los archivos distintos', () => {
    expect(
      diffContract({ openapi: 'a', permissions: 'p' }, { openapi: 'a', permissions: 'q' }),
    ).toEqual(['docs/backend/permissions.json']);
  });

  it('no lista nada si son iguales', () => {
    expect(
      diffContract({ openapi: 'a', permissions: 'p' }, { openapi: 'a', permissions: 'p' }),
    ).toEqual([]);
  });
});

describe('readBackend', () => {
  it('con un ref inexistente lanza un error que nombra el ref', () => {
    expect(() => readBackend({ repo: '.', ref: 'no-existe-xyz' })).toThrow(/no-existe-xyz/);
  });
});
