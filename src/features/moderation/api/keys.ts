import type { ModerationFilters } from '../model';

/** Claves de caché de TanStack Query para moderación. `all` invalida cola y métricas. */
export const moderationKeys = {
  all: ['moderation'] as const,
  queue: (filters: ModerationFilters) => ['moderation', 'queue', filters] as const,
  metrics: ['moderation', 'metrics'] as const,
  property: (id: string) => ['moderation', 'property', id] as const,
};
