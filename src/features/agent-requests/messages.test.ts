import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { agentRequestErrorText } from './messages';

const t = es.agentRequests.errors;
const api = (status: number, code: string) => new ApiError({ status, code, title: 'x' });

describe('agentRequestErrorText', () => {
  const byCode: Array<[string, number, string]> = [
    ['own_property_request', 422, t.ownProperty],
    ['property_not_requestable', 422, t.notRequestable],
    ['duplicate_open_request', 409, t.duplicateOpen],
    ['invalid_proposed_visit', 422, t.invalidVisit],
    ['invalid_request_message', 422, t.invalidMessage],
    ['not_request_requester', 403, t.notRequester],
    ['invalid_request_transition', 409, t.transition],
    ['agent_request_not_found', 404, t.notFound],
  ];
  it.each(byCode)('%s', (code, status, expected) => {
    expect(agentRequestErrorText(api(status, code))).toBe(expected);
  });
  it('los textos por código son todos distintos', () => {
    expect(new Set(byCode.map(([, , text]) => text)).size).toBe(byCode.length);
  });
  it.each([
    ['403', api(403, 'forbidden'), t.forbidden],
    ['422', api(422, 'validation_failed'), t.validation],
    ['red', new NetworkError(new Error('offline')), t.network],
    ['500', api(500, 'internal'), t.generic],
    ['otro', new Error('boom'), t.generic],
  ])('%s', (_, error, expected) => {
    expect(agentRequestErrorText(error)).toBe(expected);
  });
  it('429 con segundos', () => {
    expect(agentRequestErrorText(api(429, 'rate_limited'), 9)).toBe(t.rateLimited(9));
  });
});
