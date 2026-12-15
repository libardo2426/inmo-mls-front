import { z } from 'zod';
import {
  moderatedPropertySchema,
  moderationMetricsSchema,
  type ModeratedProperty,
  moderationQueuePageSchema,
  type ModerationItem,
  type ModerationMetrics,
  type ModerationQueuePage,
} from '@/lib/api/schemas';
import type { HttpClient } from '@/lib/http';
import type { Decision } from '../model';

type QueueInput = {
  kind?: ModerationItem['kind'];
  state?: 'pending' | 'closed';
  limit?: number;
  cursor?: string;
  signal?: AbortSignal;
};

export type ModerationApi = {
  queue(input: QueueInput): Promise<ModerationQueuePage>;
  metrics(signal?: AbortSignal): Promise<ModerationMetrics>;
  property(id: string, signal?: AbortSignal): Promise<ModeratedProperty>;
  decide(kind: ModerationItem['kind'], id: string, decision: Decision, note: string): Promise<void>;
  suspendProperty(id: string, reason: string): Promise<void>;
  liftSuspension(id: string): Promise<void>;
};

/** Cuerpo vacío (204). */
const noContent = z.void();

const COLLECTION = { report: 'reports', duplicate: 'duplicates' } as const;
const suspensionPath = (id: string) => `/properties/${encodeURIComponent(id)}/mls-suspension`;

/** Cliente de `/v1/moderation/*` y de la suspensión de fichas por el MLS. */
export function createModerationApi(http: HttpClient): ModerationApi {
  return {
    queue: ({ kind, state, limit, cursor, signal }) =>
      http.request({
        host: 'country',
        path: '/moderation/queue',
        query: { kind, state, limit, cursor },
        schema: moderationQueuePageSchema,
        ...(signal ? { signal } : {}),
      }),
    metrics: (signal) =>
      http.request({
        host: 'country',
        path: '/moderation/metrics',
        schema: moderationMetricsSchema,
        ...(signal ? { signal } : {}),
      }),
    property: (id, signal) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}`,
        schema: moderatedPropertySchema,
        ...(signal ? { signal } : {}),
      }),
    decide: async (kind, id, decision, note) => {
      await http.request({
        host: 'country',
        path: `/moderation/${COLLECTION[kind]}/${encodeURIComponent(id)}/${decision}`,
        method: 'POST',
        body: { note },
        schema: noContent,
      });
    },
    suspendProperty: async (id, reason) => {
      await http.request({
        host: 'country',
        path: suspensionPath(id),
        method: 'POST',
        body: { reason },
        schema: noContent,
      });
    },
    liftSuspension: async (id) => {
      await http.request({
        host: 'country',
        path: suspensionPath(id),
        method: 'DELETE',
        schema: noContent,
      });
    },
  };
}
