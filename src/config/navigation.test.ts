import { Building2, House } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { MeResponse } from '@/lib/api/schemas';
import {
  agentMeFixture,
  brokerMeFixture,
  meFixture,
  meWithPermissions,
  readOnlyMeFixture,
} from '@/test/fixtures';
import { navigation, visibleNavigation, type NavItem } from './navigation';

function meWith(permissions: Record<string, 'own' | 'agency' | 'network'>): MeResponse {
  const me = meFixture();
  if (!me.membership) throw new Error('la fixture debe traer membresía');
  return { ...me, membership: { ...me.membership, permissions } };
}

const items: NavItem[] = [
  { to: '/', label: 'Inicio', icon: House },
  { to: '/agencias', label: 'Agencias', icon: Building2, permission: 'agency.list' },
  {
    to: '/red',
    label: 'Red',
    icon: Building2,
    permission: 'agency.read',
    minScope: 'network',
  },
];

describe('visibleNavigation', () => {
  it('un ítem sin permiso siempre aparece', () => {
    expect(visibleNavigation(meWith({}), items).map((i) => i.to)).toEqual(['/']);
  });

  it('un ítem con permiso aparece solo si la sesión lo tiene, y conserva el orden', () => {
    const me = meWith({ 'agency.list': 'network', 'agency.read': 'network' });
    expect(visibleNavigation(me, items).map((i) => i.to)).toEqual(['/', '/agencias', '/red']);
  });

  it('respeta minScope', () => {
    const me = meWith({ 'agency.read': 'agency' });
    expect(visibleNavigation(me, items).map((i) => i.to)).toEqual(['/']);
  });

  it('sin membresía solo quedan los ítems sin permiso', () => {
    expect(visibleNavigation({ ...meFixture(), membership: null }, items).map((i) => i.to)).toEqual(
      ['/'],
    );
  });
});

describe('navigation', () => {
  it('contiene Inicio (sin permiso), Agencias e Inmuebles (en red) y Equipo (member.invite de agencia)', () => {
    expect(navigation).toHaveLength(8);
    expect(navigation[7]).toMatchObject({
      to: '/moderacion',
      label: 'Moderación',
      permission: 'moderation.read',
      minScope: 'network',
    });
    expect(navigation[0]).toMatchObject({ to: '/', label: 'Inicio' });
    expect(navigation[0]?.permission).toBeUndefined();
    expect(navigation[1]).toMatchObject({
      to: '/agencias',
      label: 'Agencias',
      permission: 'agency.list',
      minScope: 'network',
    });
    expect(navigation[2]).toMatchObject({
      to: '/inmuebles',
      label: 'Inmuebles',
      permission: 'property.read',
      minScope: 'network',
    });
    expect(navigation[3]).toMatchObject({
      to: '/mis-inmuebles',
      label: 'Mis inmuebles',
      permission: 'property.read',
      minScope: 'network',
      requiresAgency: true,
    });
    expect(navigation[4]).toMatchObject({
      to: '/inmuebles/nuevo',
      label: 'Nuevo inmueble',
      permission: 'property.create',
      minScope: 'agency',
      requiresAgency: true,
    });
    expect(navigation[5]).toMatchObject({
      to: '/solicitudes',
      label: 'Solicitudes',
      permission: 'agent_request.read_received',
      minScope: 'agency',
      requiresAgency: true,
    });
    expect(navigation[6]).toMatchObject({
      to: '/equipo',
      label: 'Equipo',
      permission: 'member.invite',
      minScope: 'agency',
    });
  });
});

describe('menú real', () => {
  it('el broker ve «Equipo»; un agent y el personal del MLS no', () => {
    const labels = (me: MeResponse) => visibleNavigation(me).map((item) => item.label);
    expect(labels(brokerMeFixture())).toContain('Equipo');
    expect(labels(agentMeFixture())).not.toContain('Equipo');
    expect(labels(meFixture())).not.toContain('Equipo');
  });
});

describe('menú de moderación', () => {
  it.each([
    [{ 'moderation.read': 'network' as const }, true],
    [{ 'moderation.read': 'agency' as const }, false],
    [{ 'agency.list': 'network' as const }, false],
  ])('%j → visible: %s', (permissions, visible) => {
    const labels = visibleNavigation(meWith(permissions)).map((item) => item.label);
    expect(labels.includes('Moderación')).toBe(visible);
  });
});

describe('menú «Mis inmuebles»', () => {
  const sees = (me: MeResponse) =>
    visibleNavigation(me).some((item) => item.to === '/mis-inmuebles');

  it('aparece para una sesión de inmobiliaria con property.read', () => {
    expect(sees(brokerMeFixture({ permissions: { 'property.read': 'network' } }))).toBe(true);
    expect(sees(readOnlyMeFixture())).toBe(true);
  });

  it('no aparece para personal del MLS, aunque tenga property.read', () => {
    expect(sees(meWithPermissions({ 'property.read': 'network' }))).toBe(false);
  });

  it('no aparece sin property.read', () => {
    expect(sees(brokerMeFixture({ permissions: {} }))).toBe(false);
  });
});

describe('menú «Nuevo inmueble»', () => {
  const sees = (me: MeResponse) =>
    visibleNavigation(me).some((item) => item.to === '/inmuebles/nuevo');

  it('aparece con property.create en una sesión de inmobiliaria', () => {
    expect(sees(brokerMeFixture({ permissions: { 'property.create': 'agency' } }))).toBe(true);
  });

  it('no aparece sin property.create ni para el personal del MLS', () => {
    expect(sees(readOnlyMeFixture())).toBe(false);
    expect(sees(agentMeFixture())).toBe(false);
    expect(sees(meWithPermissions({ 'property.create': 'network' }))).toBe(false);
  });
});
