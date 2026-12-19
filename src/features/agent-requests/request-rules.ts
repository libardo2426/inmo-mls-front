import type { AgentRequest, MeResponse } from '@/lib/api/schemas';
import { can } from '@/lib/permissions';
import type { Inbox } from './api/agent-requests-api';

/** Lo que se lee de la ficha; una feature no importa de otra, así que se pide solo lo necesario. */
export type RequestableProperty = {
  status: string;
  mandates: ReadonlyArray<{ mine: boolean; active: boolean }>;
};

const REQUESTABLE = new Set(['active', 'reserved']);

/**
 * Si se ofrece «Solicitar» en la ficha. El detalle no trae `allowedActions` para esto: se decide con
 * el permiso, el estado y que la inmobiliaria no tenga un encargo vigente. El bloqueo real es del backend.
 */
export function canRequestProperty(me: MeResponse, property: RequestableProperty): boolean {
  return (
    can(me, 'agent_request.create') &&
    REQUESTABLE.has(property.status) &&
    !property.mandates.some((mandate) => mandate.mine && mandate.active)
  );
}

/** Acciones de una fila: permiso más estado, porque la solicitud no trae `allowedActions`. */
export function rowActions(
  me: MeResponse,
  inbox: Inbox,
  request: Pick<AgentRequest, 'status'>,
): { answer: boolean; close: boolean } {
  const open = request.status !== 'closed';
  if (inbox === 'received') {
    const handle = can(me, 'agent_request.handle_received');
    return { answer: handle && request.status === 'new', close: handle && open };
  }
  return { answer: false, close: can(me, 'agent_request.close_sent') && open };
}

/** Bandejas que la sesión puede leer. */
export function availableInboxes(me: MeResponse): Inbox[] {
  const inboxes: Inbox[] = [];
  if (can(me, 'agent_request.read_received')) inboxes.push('received');
  if (can(me, 'agent_request.read_sent')) inboxes.push('sent');
  return inboxes;
}
