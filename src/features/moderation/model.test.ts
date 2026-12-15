import { describe, expect, it } from 'vitest';
import { meWithPermissions } from '@/test/fixtures';
import { decisionsFor, parseModerationFilters, suspensionActionFor } from './model';

describe('parseModerationFilters', () => {
  it.each([
    [{}, { kind: 'all', state: 'pending' }],
    [
      { kind: 'raro', state: 'raro' },
      { kind: 'all', state: 'pending' },
    ],
    [{ kind: 'report' }, { kind: 'report', state: 'pending' }],
    [
      { kind: 'duplicate', state: 'closed' },
      { kind: 'duplicate', state: 'closed' },
    ],
    [
      { kind: ['report'], state: 1 },
      { kind: 'all', state: 'pending' },
    ],
  ])('%j → %j', (search, expected) => {
    expect(parseModerationFilters(search)).toEqual(expected);
  });
});

describe('decisionsFor', () => {
  const admin = meWithPermissions({ 'moderation.read': 'network', 'moderation.decide': 'network' });
  const compliance = meWithPermissions({ 'moderation.read': 'network' });

  it.each([
    ['report', 'open', ['resolve', 'dismiss']],
    ['report', 'resolved', []],
    ['report', 'dismissed', []],
    ['duplicate', 'pending', ['confirm', 'dismiss']],
    ['duplicate', 'confirmed', []],
    ['duplicate', 'dismissed', []],
  ] as const)('%s %s → %j con moderation.decide', (kind, status, expected) => {
    expect(decisionsFor({ kind, status }, admin)).toEqual(expected);
  });

  it.each([
    ['report', 'open'],
    ['duplicate', 'pending'],
  ] as const)('%s %s → nada sin moderation.decide', (kind, status) => {
    expect(decisionsFor({ kind, status }, compliance)).toEqual([]);
  });

  it('un alcance menor que red no alcanza', () => {
    const me = meWithPermissions({ 'moderation.decide': 'agency' });
    expect(decisionsFor({ kind: 'report', status: 'open' }, me)).toEqual([]);
  });
});

describe('suspensionActionFor', () => {
  const suspended = { since: '2026-11-03T15:00:00.000Z', reason: 'Fotos falsas' };
  const allowed = (moderate: boolean) =>
    ({ moderate }) as Parameters<typeof suspensionActionFor>[0]['allowedActions'];

  it.each([
    [true, null, 'suspend'],
    [true, suspended, 'lift'],
    [false, null, null],
    [false, suspended, null],
  ])('moderate=%s, mlsSuspension=%j → %s', (moderate, mlsSuspension, expected) => {
    expect(suspensionActionFor({ mlsSuspension, allowedActions: allowed(moderate) })).toBe(
      expected,
    );
  });
});
