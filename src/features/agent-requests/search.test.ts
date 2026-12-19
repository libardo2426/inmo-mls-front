import { describe, expect, it } from 'vitest';
import { agentRequestsSearchSchema, effectiveStatus, resolveInbox } from './search';

describe('agentRequestsSearchSchema', () => {
  it('por defecto: recibidas y sin estado', () => {
    expect(agentRequestsSearchSchema.parse({})).toEqual({ bandeja: 'recibidas' });
  });
  it('valores inválidos caen al defecto', () => {
    expect(agentRequestsSearchSchema.parse({ bandeja: 'x', estado: 'xyz' })).toEqual({
      bandeja: 'recibidas',
    });
  });
  it('conserva valores válidos y el cursor', () => {
    expect(
      agentRequestsSearchSchema.parse({ bandeja: 'enviadas', estado: 'closed', cursor: 'c1' }),
    ).toEqual({ bandeja: 'enviadas', estado: 'closed', cursor: 'c1' });
  });
});

describe('effectiveStatus', () => {
  it('recibidas sin estado es new; todas es sin filtro', () => {
    expect(effectiveStatus('recibidas', undefined)).toBe('new');
    expect(effectiveStatus('recibidas', 'todas')).toBeUndefined();
    expect(effectiveStatus('recibidas', 'answered')).toBe('answered');
  });
  it('enviadas sin estado no filtra', () => {
    expect(effectiveStatus('enviadas', undefined)).toBeUndefined();
    expect(effectiveStatus('enviadas', 'new')).toBe('new');
  });
});

describe('resolveInbox', () => {
  it('usa la pedida si está permitida', () => {
    expect(resolveInbox('enviadas', ['received', 'sent'])).toBe('sent');
  });
  it('cae a la permitida si la pedida no lo está', () => {
    expect(resolveInbox('enviadas', ['received'])).toBe('received');
  });
  it('sin bandejas, null', () => {
    expect(resolveInbox('recibidas', [])).toBeNull();
  });
});
