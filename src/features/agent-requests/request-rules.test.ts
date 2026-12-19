import { describe, expect, it } from 'vitest';
import {
  agentRequestFixture,
  agentMeFixture,
  brokerMeFixture,
  propertyDetailFixture,
  readOnlyMeFixture,
} from '@/test/fixtures';
import {
  availableInboxes,
  canRequestProperty,
  rowActions,
  type RequestableProperty,
} from './request-rules';

const ME = brokerMeFixture({
  permissions: {
    'agent_request.create': 'own',
    'agent_request.read_sent': 'agency',
    'agent_request.close_sent': 'agency',
    'agent_request.read_received': 'agency',
    'agent_request.handle_received': 'agency',
  },
});
const property = (over: Record<string, unknown> = {}) =>
  propertyDetailFixture(over) as unknown as RequestableProperty;
const request = (over: Record<string, unknown> = {}) =>
  agentRequestFixture(over) as unknown as Parameters<typeof rowActions>[2];

describe('canRequestProperty', () => {
  it('falso sin agent_request.create', () => {
    expect(canRequestProperty(readOnlyMeFixture(), property({ status: 'active' }))).toBe(false);
  });
  it.each(['draft', 'closed', 'suspended'])('falso con el inmueble en %s', (status) => {
    expect(canRequestProperty(ME, property({ status }))).toBe(false);
  });
  it('falso con un encargo propio vigente', () => {
    const base = propertyDetailFixture().mandates[0] as object;
    expect(
      canRequestProperty(
        ME,
        property({ status: 'active', mandates: [{ ...base, mine: true, active: true }] }),
      ),
    ).toBe(false);
  });
  it.each(['active', 'reserved'])('verdadero con %s y sin encargo propio', (status) => {
    expect(canRequestProperty(ME, property({ status }))).toBe(true);
  });
});

describe('rowActions', () => {
  it('recibida nueva con handle_received: responder y cerrar', () => {
    expect(rowActions(ME, 'received', request())).toEqual({ answer: true, close: true });
  });
  it('recibida respondida: solo cerrar', () => {
    expect(rowActions(ME, 'received', request({ status: 'answered' }))).toEqual({
      answer: false,
      close: true,
    });
  });
  it('cerrada: nada', () => {
    expect(rowActions(ME, 'received', request({ status: 'closed' }))).toEqual({
      answer: false,
      close: false,
    });
  });
  it('read_only: nada en ninguna bandeja', () => {
    expect(rowActions(readOnlyMeFixture(), 'received', request())).toEqual({
      answer: false,
      close: false,
    });
    expect(rowActions(readOnlyMeFixture(), 'sent', request())).toEqual({
      answer: false,
      close: false,
    });
  });
  it('enviada con close_sent: solo cerrar; sin él, nada', () => {
    expect(rowActions(ME, 'sent', request())).toEqual({ answer: false, close: true });
    expect(rowActions(agentMeFixture(), 'sent', request())).toEqual({
      answer: false,
      close: false,
    });
  });
});

describe('availableInboxes', () => {
  it('con ambos permisos, ambas bandejas', () => {
    expect(availableInboxes(ME)).toEqual(['received', 'sent']);
  });
  it('sin read_sent, solo recibidas', () => {
    const me = brokerMeFixture({ permissions: { 'agent_request.read_received': 'agency' } });
    expect(availableInboxes(me)).toEqual(['received']);
  });
  it('sin ningún permiso, ninguna', () => {
    expect(availableInboxes(brokerMeFixture({ permissions: {} }))).toEqual([]);
  });
});
