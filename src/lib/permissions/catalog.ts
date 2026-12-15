/**
 * Permisos de usuario que el backend puede entregar en `GET /v1/me`. La fuente es
 * `docs/backend/permissions.json`, que genera `pnpm contract:sync` desde el catálogo
 * del backend. Los permisos de sistema nunca llegan al frontend. Un test compara esta
 * lista con ese archivo.
 */
export const PERMISSIONS = [
  'property.read',
  'property.create',
  'property.update',
  'property.publish',
  'property.close',
  'property.moderate',
  'property.read_unpublished',
  'mandate.create',
  'mandate.update',
  'mandate.terminate',
  'mandate.terminate_any',
  'media.manage',
  'document.manage',
  'document.read_support',
  'agent_request.create',
  'agent_request.read_sent',
  'agent_request.close_sent',
  'agent_request.read_received',
  'agent_request.handle_received',
  'property_report.create',
  'property_report.read_sent',
  'moderation.read',
  'moderation.decide',
  'agency.read',
  'agency.list',
  'agency.update',
  'agency.resubmit',
  'agency.approve',
  'agency.request_changes',
  'agency.reject',
  'agency.suspend',
  'agency.reactivate',
  'member.invite',
  'member.update_role',
  'member.read',
  'member.terminate',
  'member.terminate_any',
  'mls_staff.read',
  'mls_staff.invite',
  'mls_staff.terminate',
  'tenant_config.read',
  'tenant_config.publish',
  'tenant_summary.read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Alcance de un permiso, de menor a mayor: `own` < `agency` < `network`. */
export type Scope = 'own' | 'agency' | 'network';
