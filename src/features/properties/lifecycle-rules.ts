import type { PropertyDetail } from './api/property-detail-schema';
import type { LifecycleTransition } from './api/properties-api';
import { ENABLED_OPERATIONS } from './operations';

export type LifecycleAction =
  'publish' | 'suspend' | 'resume' | 'reserve' | 'cancelReservation' | 'close';

/** Orden en que se ofrecen las acciones en el panel. */
export const LIFECYCLE_ORDER: readonly LifecycleAction[] = [
  'publish',
  'resume',
  'reserve',
  'cancelReservation',
  'suspend',
  'close',
];

/** Acciones que el servidor permite hoy, solo para las operaciones habilitadas. */
export function availableLifecycleActions(
  allowed: PropertyDetail['allowedActions'],
): LifecycleAction[] {
  return LIFECYCLE_ORDER.filter((action) =>
    ENABLED_OPERATIONS.some((operation) => allowed[action][operation]),
  );
}

export const CONFIRMATION: Record<LifecycleAction, 'strong' | 'simple' | 'none'> = {
  publish: 'none',
  resume: 'none',
  reserve: 'simple',
  cancelReservation: 'simple',
  suspend: 'simple',
  close: 'strong',
};

export const TRANSITION_PATH: Record<Exclude<LifecycleAction, 'close'>, LifecycleTransition> = {
  publish: 'publish',
  suspend: 'suspend',
  resume: 'resume',
  reserve: 'reserve',
  cancelReservation: 'cancel-reservation',
};

export type Mandate = PropertyDetail['mandates'][number];

/** El servidor no expone un permiso de prórroga: se ofrece al dueño de un encargo vigente. */
export const canExtend = (mandate: Mandate): boolean => mandate.active && mandate.mine;

/** Compara fechas `YYYY-MM-DD` (orden lexicográfico = cronológico). */
export const isLaterDate = (next: string, current: string): boolean => next > current;
