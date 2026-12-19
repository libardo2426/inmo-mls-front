import { z } from 'zod';
import type { AgentRequestStatus } from '@/lib/api/schemas';
import type { Inbox } from './api/agent-requests-api';

export const agentRequestsSearchSchema = z.object({
  bandeja: z.enum(['recibidas', 'enviadas']).catch('recibidas'),
  estado: z.enum(['new', 'answered', 'closed', 'todas']).optional().catch(undefined),
  cursor: z.string().optional().catch(undefined),
});
export type AgentRequestsSearch = z.infer<typeof agentRequestsSearchSchema>;

/** Estado que se pide al servidor: Recibidas abre en «Nuevas»; «todas» no se envía. */
export function effectiveStatus(
  bandeja: AgentRequestsSearch['bandeja'],
  estado: AgentRequestsSearch['estado'],
): AgentRequestStatus | undefined {
  if (estado === 'todas') return undefined;
  if (estado === undefined) return bandeja === 'recibidas' ? 'new' : undefined;
  return estado;
}

/** Bandeja a mostrar: la de la URL si la sesión puede leerla; si no, la primera permitida. */
export function resolveInbox(
  bandeja: AgentRequestsSearch['bandeja'],
  available: Inbox[],
): Inbox | null {
  const wanted: Inbox = bandeja === 'recibidas' ? 'received' : 'sent';
  return available.includes(wanted) ? wanted : (available[0] ?? null);
}
