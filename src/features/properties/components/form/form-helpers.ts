import { es } from '@/lib/i18n/es';
import type { PropertyFormField, ScalarField } from '../../property-form';

/** Props comunes de los pasos del asistente. */
export type StepProps = {
  values: import('../../property-form').PropertyFormValues;
  invalid: ReadonlySet<PropertyFormField>;
  set: (field: ScalarField, value: string | boolean) => void;
};

/** Mensaje en español del campo si está marcado como inválido; `null` si no. */
export function fieldError(
  invalid: ReadonlySet<PropertyFormField>,
  field: ScalarField,
): string | null {
  return invalid.has(field)
    ? es.properties.form.errors[field as keyof typeof es.properties.form.errors]
    : null;
}
