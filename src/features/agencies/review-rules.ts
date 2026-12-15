import type { AgencyApplication, MeResponse } from '@/lib/api/schemas';
import { can, type Permission } from '@/lib/permissions';

export type ReviewAction = 'approve' | 'requestChanges' | 'reject';

export const REASON_MAX = 2000;

const PERMISSION: Record<ReviewAction, Permission> = {
  approve: 'agency.approve',
  requestChanges: 'agency.request_changes',
  reject: 'agency.reject',
};

/**
 * Qué acciones de revisión se ofrecen: permiso de red **y** solicitud `pending`. Es solo UX
 * (el backend aún no manda `allowedActions`, B-15); el servidor decide y su error se muestra.
 */
export function reviewActionsFor(
  me: MeResponse,
  agency: Pick<AgencyApplication, 'status'>,
): Record<ReviewAction, boolean> {
  const pending = agency.status === 'pending';
  const allowed = (action: ReviewAction) => pending && can(me, PERMISSION[action], 'network');
  return {
    approve: allowed('approve'),
    requestChanges: allowed('requestChanges'),
    reject: allowed('reject'),
  };
}

export type LifecycleAction = 'suspend' | 'reactivate';

/** Suspender una inmobiliaria activa o reactivar una suspendida: permiso de red **y** estado. */
export function lifecycleActionsFor(
  me: MeResponse,
  agency: Pick<AgencyApplication, 'status'>,
): Record<LifecycleAction, boolean> {
  return {
    suspend: agency.status === 'active' && can(me, 'agency.suspend', 'network'),
    reactivate: agency.status === 'suspended' && can(me, 'agency.reactivate', 'network'),
  };
}

export { matchesName } from '@/lib/text/matches-name';
