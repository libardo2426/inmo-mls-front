import { useId } from 'react';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import type { PropertyDefinitions } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import type { AttributeValue } from '../../definitions-zod';
import { DefinitionFields } from './DefinitionFields';
import { fieldError, type StepProps } from './form-helpers';
import { FormText } from './FormText';

const t = es.properties.form;

type Props = StepProps & {
  definitions: {
    status: 'pending' | 'error' | 'success';
    data: PropertyDefinitions | undefined;
    error: unknown;
    refetch: () => void;
  };
  onAttribute: (code: string, value: AttributeValue | undefined) => void;
  onToggleFeature: (code: string) => void;
};

/** Paso 2: áreas, descripción y los campos del tipo de inmueble elegido. */
export function CharacteristicsStep({
  values,
  invalid,
  set,
  definitions,
  onAttribute,
  onToggleFeature,
}: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormText
          id={`${id}-built`}
          label={t.fields.builtArea}
          value={values.builtArea}
          onChange={(value) => set('builtArea', value)}
          error={fieldError(invalid, 'builtArea')}
          inputMode="decimal"
          help={t.help.area}
        />
        <FormText
          id={`${id}-land`}
          label={t.fields.landArea}
          value={values.landArea}
          onChange={(value) => set('landArea', value)}
          error={fieldError(invalid, 'landArea')}
          inputMode="decimal"
        />
        <div className="sm:col-span-2">
          <FormText
            id={`${id}-description`}
            label={t.fields.description}
            value={values.description}
            onChange={(value) => set('description', value)}
            error={fieldError(invalid, 'description')}
            multiline
          />
        </div>
      </div>
      {definitions.status === 'pending' ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : null}
      {definitions.status === 'error' ? (
        <ErrorState error={definitions.error} onRetry={definitions.refetch} />
      ) : null}
      {definitions.data ? (
        <DefinitionFields
          definitions={definitions.data}
          values={values.attributes}
          features={values.features}
          invalid={invalid}
          onAttribute={onAttribute}
          onToggleFeature={onToggleFeature}
        />
      ) : null}
    </div>
  );
}
