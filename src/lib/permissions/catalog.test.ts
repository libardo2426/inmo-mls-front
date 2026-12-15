import { describe, expect, it } from 'vitest';
import backendPermissions from '../../../docs/backend/permissions.json';
import { PERMISSIONS } from './catalog';

/** Permisos de audiencia `system` del backend: solo el actor de los jobs del worker. */
const SYSTEM_PERMISSIONS = [
  'media.process',
  'upload.cleanup',
  'mandate.expire',
  'mandate.notify_expiry',
  'agency_suspension.apply',
  'notification.send',
  'outbox.dispatch',
  'outbox.purge',
  'audit.verify_chain',
  'audit.ensure_partitions',
  'config_audit.deliver',
  'user_index.write',
  'duplicate_candidate.record',
];

describe('catálogo de permisos', () => {
  it('coincide exactamente con los permisos de usuario del backend', () => {
    expect([...PERMISSIONS].sort()).toEqual([...backendPermissions].sort());
  });

  it('no tiene duplicados', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it('no incluye permisos de sistema', () => {
    for (const name of SYSTEM_PERMISSIONS) expect(PERMISSIONS).not.toContain(name);
  });
});
