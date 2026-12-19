import { useId } from 'react';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { Field, FieldLabel } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import type { PropertyTypeOption } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { MunicipalitySelect } from '@/lib/territory/MunicipalitySelect';
import { fieldError, type StepProps } from './form-helpers';
import { FormSelect } from './FormSelect';
import { FormText } from './FormText';

const t = es.properties.form;

type Props = StepProps & {
  types: {
    status: 'pending' | 'error' | 'success';
    items: PropertyTypeOption[] | undefined;
    error: unknown;
    refetch: () => void;
  };
  municipalityLabel: string;
  /** En la edición la matrícula se muestra pero no se cambia. */
  identifierReadOnly?: boolean;
  onType: (code: string) => void;
  onMunicipality: (code: string, label: string) => void;
};

/** Paso 1: tipo, matrícula, municipio, dirección y coordenadas. */
export function LocationStep({
  values,
  invalid,
  set,
  types,
  municipalityLabel,
  identifierReadOnly = false,
  onType,
  onMunicipality,
}: Props) {
  const id = useId();
  const identifierLabel = useMe().config.uniqueIdentifierLabel;
  const municipalityError = fieldError(invalid, 'territorialUnitCode');
  const municipalityId = `${id}-municipality`;

  let typeField;
  if (types.status === 'pending') {
    typeField = <Skeleton className="h-8 w-full" aria-label={t.loadingTypes} />;
  } else if (types.status === 'error') {
    typeField = <ErrorState error={types.error} onRetry={types.refetch} />;
  } else if (!types.items?.length) {
    typeField = <EmptyState title={t.typesEmpty} />;
  } else {
    typeField = (
      <FormSelect
        id={`${id}-type`}
        label={t.fields.propertyType}
        value={values.propertyType}
        onChange={onType}
        options={types.items.map((type) => ({ value: type.code, label: type.label }))}
        placeholder={t.fields.propertyTypePlaceholder}
        error={fieldError(invalid, 'propertyType')}
        required
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">{typeField}</div>
      <FormText
        id={`${id}-identifier`}
        label={identifierLabel}
        value={values.uniqueIdentifier}
        onChange={(value) => set('uniqueIdentifier', value)}
        error={fieldError(invalid, 'uniqueIdentifier')}
        required
        readOnly={identifierReadOnly}
      />
      <Field data-invalid={municipalityError !== null}>
        <FieldLabel htmlFor={municipalityId}>
          {t.fields.territorialUnitCode}
          <span aria-hidden="true"> *</span>
        </FieldLabel>
        <MunicipalitySelect
          id={municipalityId}
          label={municipalityLabel}
          invalid={municipalityError !== null}
          describedBy={municipalityError ? `${municipalityId}-error` : undefined}
          onSelect={onMunicipality}
        />
        {municipalityError ? (
          <p id={`${municipalityId}-error`} role="alert" className="text-destructive text-sm">
            {municipalityError}
          </p>
        ) : null}
      </Field>
      <div className="sm:col-span-2">
        <FormText
          id={`${id}-address`}
          label={t.fields.address}
          value={values.address}
          onChange={(value) => set('address', value)}
          error={fieldError(invalid, 'address')}
          autoComplete="street-address"
          required
        />
      </div>
      <FormSelect
        id={`${id}-visibility`}
        label={t.fields.addressVisibility}
        value={values.addressVisibility}
        onChange={(value) => set('addressVisibility', value)}
        options={(['exact', 'approximate', 'hidden'] as const).map((value) => ({
          value,
          label: t.fields.visibility[value],
        }))}
        error={fieldError(invalid, 'addressVisibility')}
      />
      <div className="hidden sm:block" />
      <FormText
        id={`${id}-latitude`}
        label={t.fields.latitude}
        value={values.latitude}
        onChange={(value) => set('latitude', value)}
        error={fieldError(invalid, 'latitude')}
        inputMode="decimal"
        help={t.help.coordinates}
      />
      <FormText
        id={`${id}-longitude`}
        label={t.fields.longitude}
        value={values.longitude}
        onChange={(value) => set('longitude', value)}
        error={fieldError(invalid, 'longitude')}
        inputMode="decimal"
      />
    </div>
  );
}
