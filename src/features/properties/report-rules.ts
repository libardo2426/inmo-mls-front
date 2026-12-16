import type { MeResponse } from '@/lib/api/schemas';
import { can } from '@/lib/permissions';
import type { PropertyDetail } from './api/property-detail-schema';

/**
 * Si se ofrece «Reportar ficha». El contrato aún no trae `allowedActions.report`: se decide con el
 * permiso y con que la inmobiliaria no tenga un encargo vigente. El bloqueo real es del backend.
 */
export function canReportProperty(me: MeResponse, property: PropertyDetail): boolean {
  return (
    can(me, 'property_report.create') &&
    !property.mandates.some((mandate) => mandate.mine && mandate.active)
  );
}
