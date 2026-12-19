import { z } from 'zod';
import type { PropertyDefinitions } from '@/lib/api/schemas';

export type AttributeValue = string | number | boolean;
export type DefinitionField = PropertyDefinitions['groups'][number]['fields'][number];

/** Todos los campos de todos los grupos, en el orden en que se muestran. */
export function definitionFields(defs: PropertyDefinitions): DefinitionField[] {
  return defs.groups.flatMap((group) => group.fields);
}

export function definitionFeatureCodes(defs: PropertyDefinitions): Set<string> {
  return new Set(defs.groups.flatMap((group) => group.features.map((f) => f.code)));
}

const withRange = (schema: z.ZodNumber, field: DefinitionField): z.ZodNumber => {
  let out = schema;
  if (field.min !== undefined) out = out.min(field.min);
  if (field.max !== undefined) out = out.max(field.max);
  return out;
};

function fieldSchema(field: DefinitionField): z.ZodType<AttributeValue> {
  switch (field.type) {
    case 'text': {
      let text = z.string().trim();
      if (field.required) text = text.min(1);
      if (field.maxLength !== undefined) text = text.max(field.maxLength);
      return text;
    }
    case 'integer':
      return withRange(z.number().int(), field);
    case 'number':
      return withRange(z.number(), field);
    case 'boolean':
      return z.boolean();
    case 'enum': {
      const codes = (field.options ?? []).map((option) => option.code);
      const [first, ...rest] = codes;
      return first === undefined ? z.string() : z.enum([first, ...rest]);
    }
    case 'date':
      return z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  }
}

/**
 * Esquema de `attributes` armado con las reglas del tipo (requerido, rangos, longitud, opciones).
 * Ayuda a validar antes de enviar; el servidor sigue siendo la autoridad (422 `invalid_attributes`).
 */
export function attributesSchema(
  defs: PropertyDefinitions,
): z.ZodType<Record<string, AttributeValue>> {
  const shape: Record<string, z.ZodType<AttributeValue | undefined>> = {};
  for (const field of definitionFields(defs)) {
    const schema = fieldSchema(field);
    shape[field.code] = field.required ? schema : schema.optional();
  }
  return z.object(shape).strict() as z.ZodType<Record<string, AttributeValue>>;
}

/** Separa los atributos que el tipo define de los que no (al cambiar de tipo). */
export function pruneAttributes(
  values: Record<string, AttributeValue>,
  defs: PropertyDefinitions,
): { kept: Record<string, AttributeValue>; dropped: string[] } {
  const known = new Set(definitionFields(defs).map((f) => f.code));
  const kept: Record<string, AttributeValue> = {};
  const dropped: string[] = [];
  for (const [code, value] of Object.entries(values)) {
    if (known.has(code)) kept[code] = value;
    else dropped.push(code);
  }
  return { kept, dropped };
}

export function pruneFeatures(
  codes: string[],
  defs: PropertyDefinitions,
): { kept: string[]; dropped: string[] } {
  const known = definitionFeatureCodes(defs);
  return {
    kept: codes.filter((code) => known.has(code)),
    dropped: codes.filter((code) => !known.has(code)),
  };
}
