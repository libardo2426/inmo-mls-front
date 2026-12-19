import {
  Building2,
  CirclePlus,
  House,
  HousePlus,
  Inbox,
  Landmark,
  ShieldAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { es } from '@/lib/i18n/es';
import type { MeResponse } from '@/lib/api/schemas';
import { can, type Permission, type Scope } from '@/lib/permissions';

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Permiso que exige el ítem; sin él, basta con tener membresía. */
  permission?: Permission;
  minScope?: Scope;
  /** Solo para sesiones que pertenecen a una inmobiliaria. */
  requiresAgency?: boolean;
};

/**
 * Menú del panel (ADR-0004 §5). Solo lleva ítems con pantalla real: cada fase agrega
 * el suyo con el permiso que lo habilita.
 */
export const navigation: readonly NavItem[] = [
  { to: '/', label: es.nav.home, icon: House },
  {
    to: '/agencias',
    label: es.nav.agencies,
    icon: Building2,
    permission: 'agency.list',
    minScope: 'network',
  },
  {
    to: '/inmuebles',
    label: es.nav.properties,
    icon: Landmark,
    permission: 'property.read',
    minScope: 'network',
  },
  {
    to: '/mis-inmuebles',
    label: es.nav.myProperties,
    icon: HousePlus,
    permission: 'property.read',
    minScope: 'network',
    requiresAgency: true,
  },
  {
    to: '/inmuebles/nuevo',
    label: es.nav.newProperty,
    icon: CirclePlus,
    permission: 'property.create',
    minScope: 'agency',
    requiresAgency: true,
  },
  {
    to: '/solicitudes',
    label: es.nav.requests,
    icon: Inbox,
    permission: 'agent_request.read_received',
    minScope: 'agency',
    requiresAgency: true,
  },
  {
    to: '/equipo',
    label: es.nav.team,
    icon: Users,
    permission: 'member.invite',
    minScope: 'agency',
  },
  {
    to: '/moderacion',
    label: es.nav.moderation,
    icon: ShieldAlert,
    permission: 'moderation.read',
    minScope: 'network',
  },
];

/** Los ítems que la sesión puede ver, en el orden declarado. */
export function visibleNavigation(
  me: MeResponse,
  items: readonly NavItem[] = navigation,
): NavItem[] {
  return items.filter(
    (item) =>
      (item.permission === undefined || can(me, item.permission, item.minScope)) &&
      (!item.requiresAgency || Boolean(me.membership?.agencyId)),
  );
}
