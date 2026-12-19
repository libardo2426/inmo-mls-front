import { z } from 'zod';
import type { PropertyDetail } from './api/property-detail-schema';
import { ENABLED_OPERATIONS } from './operations';

export const EDIT_SECTIONS = ['datos', 'precios', 'fotos', 'documentos'] as const;
export type EditSection = (typeof EDIT_SECTIONS)[number];

export type EditSearch = { seccion: EditSection; duplicados: string[] };
/** Lo que se escribe en la URL: `duplicados` solo aparece si hay alguno. */
export type EditSearchInput = { seccion: EditSection; duplicados?: string[] };

export function toEditSearchInput(search: EditSearch): EditSearchInput {
  return search.duplicados.length > 0
    ? { seccion: search.seccion, duplicados: search.duplicados }
    : { seccion: search.seccion };
}

const MAX_DUPLICATES = 20;
const uuid = z.uuid();

/** Search params de la edición: sección activa y posibles duplicados recién detectados. */
export function parseEditSearch(search: Record<string, unknown>): EditSearch {
  const seccion = EDIT_SECTIONS.find((s) => s === search.seccion) ?? 'datos';
  const raw = Array.isArray(search.duplicados) ? (search.duplicados as unknown[]) : [];
  const duplicados = raw
    .filter((id): id is string => typeof id === 'string' && uuid.safeParse(id).success)
    .slice(0, MAX_DUPLICATES);
  return { seccion, duplicados };
}

/** Secciones que el servidor deja editar (nunca por rol): decide `allowedActions`. */
export function editableSections(actions: PropertyDetail['allowedActions']): EditSection[] {
  const pricing = ENABLED_OPERATIONS.some(
    (operation) => actions.setListPrice[operation] || actions.setOfferedCommission[operation],
  );
  const allowed: Record<EditSection, boolean> = {
    datos: actions.update,
    precios: pricing,
    fotos: actions.manageMedia,
    documentos: actions.manageDocuments,
  };
  return EDIT_SECTIONS.filter((section) => allowed[section]);
}
