import type { MeResponse, ModeratedProperty, ModerationItem } from '@/lib/api/schemas';
import { can } from '@/lib/permissions';

export type ModerationFilters = {
  kind: ModerationItem['kind'] | 'all';
  state: 'pending' | 'closed';
};

export const KIND_FILTERS: readonly ModerationFilters['kind'][] = ['all', 'report', 'duplicate'];
export const STATE_FILTERS: readonly ModerationFilters['state'][] = ['pending', 'closed'];

/** Filtros de la URL: un valor desconocido o ausente cae al valor por defecto. */
export function parseModerationFilters(search: Record<string, unknown>): ModerationFilters {
  return {
    kind: KIND_FILTERS.find((kind) => kind === search.kind) ?? 'all',
    state: STATE_FILTERS.find((state) => state === search.state) ?? 'pending',
  };
}

export type Decision = 'resolve' | 'dismiss' | 'confirm';

/** Decisiones que se ofrecen: permiso de red **y** caso todavía abierto. El servidor decide. */
export function decisionsFor(
  item: Pick<ModerationItem, 'kind' | 'status'>,
  me: MeResponse,
): Decision[] {
  if (!can(me, 'moderation.decide', 'network')) return [];
  if (item.kind === 'report') return item.status === 'open' ? ['resolve', 'dismiss'] : [];
  return item.status === 'pending' ? ['confirm', 'dismiss'] : [];
}

export type SuspensionAction = 'suspend' | 'lift';

/** Si se ofrece lo decide `allowedActions.moderate`; cuál, la presencia de `mlsSuspension`. */
export function suspensionActionFor(
  property: Pick<ModeratedProperty, 'mlsSuspension' | 'allowedActions'>,
): SuspensionAction | null {
  if (!property.allowedActions.moderate) return null;
  return property.mlsSuspension ? 'lift' : 'suspend';
}
