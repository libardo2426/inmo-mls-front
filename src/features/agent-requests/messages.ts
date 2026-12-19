import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';

const t = es.agentRequests.errors;

const CODE_TEXTS: Record<string, string> = {
  own_property_request: t.ownProperty,
  property_not_requestable: t.notRequestable,
  duplicate_open_request: t.duplicateOpen,
  invalid_proposed_visit: t.invalidVisit,
  invalid_request_message: t.invalidMessage,
  not_request_requester: t.notRequester,
  invalid_request_transition: t.transition,
  agent_request_not_found: t.notFound,
};

/** Mensaje en español para un error de solicitudes. Decide por `code` y estado, nunca por `title`. */
export function agentRequestErrorText(error: unknown, waitingSeconds = 0): string {
  if (error instanceof NetworkError) return t.network;
  if (!(error instanceof ApiError)) return t.generic;
  const byCode = CODE_TEXTS[error.code];
  if (byCode) return byCode;
  switch (error.status) {
    case 403:
      return t.forbidden;
    case 404:
      return t.notFound;
    case 422:
      return t.validation;
    case 429:
      return t.rateLimited(waitingSeconds);
    default:
      return t.generic;
  }
}
