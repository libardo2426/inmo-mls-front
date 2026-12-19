import { useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import type { PropertyDefinitions } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { AttributeValue, DefinitionField } from '../../definitions-zod';
import { normalizeDecimal } from '../../money-input';
import type { PropertyFormField } from '../../property-form';

const t = es.properties.form.definitions;

type Props = {
  definitions: PropertyDefinitions;
  values: Record<string, AttributeValue>;
  features: string[];
  invalid: ReadonlySet<PropertyFormField>;
  onAttribute: (code: string, value: AttributeValue | undefined) => void;
  onToggleFeature: (code: string) => void;
};

function messageFor(field: DefinitionField, value: AttributeValue | undefined): string {
  if (value === undefined || value === '') return field.required ? t.required : t.invalid;
  if (field.type === 'integer' || field.type === 'number') {
    if (typeof value !== 'number') return t.notNumber;
    const { min, max } = field;
    if (min !== undefined && max !== undefined) return t.range(min, max);
    if (min !== undefined) return t.atLeast(min);
    if (max !== undefined) return t.atMost(max);
    return t.notNumber;
  }
  if (field.type === 'text' && field.maxLength !== undefined) return t.maxLength(field.maxLength);
  if (field.type === 'enum') return t.invalidOption;
  if (field.type === 'date') return t.invalidDate;
  return t.invalid;
}

/** Los grupos de campos y características de `definitions` para el tipo de inmueble elegido. */
export function DefinitionFields({
  definitions,
  values,
  features,
  invalid,
  onAttribute,
  onToggleFeature,
}: Props) {
  const id = useId();
  const locale = useMe().config.locale;
  // Texto que la persona está escribiendo en los campos numéricos (conserva "3," mientras escribe).
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const display = (code: string): string => {
    const draft = drafts[code];
    if (draft !== undefined) return draft;
    const value = values[code];
    if (value === undefined) return '';
    return typeof value === 'number'
      ? new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 6 }).format(
          value,
        )
      : String(value);
  };

  const parseNumber = (text: string): AttributeValue | undefined => {
    const trimmed = text.trim();
    if (trimmed === '') return undefined;
    const normalized = normalizeDecimal(trimmed, locale);
    return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : trimmed;
  };

  function control(field: DefinitionField) {
    const inputId = `${id}-${field.code}`;
    const path = `attributes.${field.code}` as const;
    const isInvalid = invalid.has(path);
    const errorId = `${inputId}-error`;
    const common = {
      id: inputId,
      'aria-invalid': isInvalid || undefined,
      'aria-describedby': isInvalid ? errorId : undefined,
      required: field.required,
    };
    const label = (
      <FieldLabel htmlFor={inputId}>
        {field.label}
        {field.required ? <span aria-hidden="true"> *</span> : null}
      </FieldLabel>
    );
    const error = isInvalid ? (
      <p id={errorId} role="alert" className="text-destructive text-sm">
        {messageFor(field, values[field.code])}
      </p>
    ) : null;

    if (field.type === 'boolean') {
      return (
        <Field key={field.code} orientation="horizontal" data-invalid={isInvalid}>
          <Checkbox
            id={inputId}
            checked={values[field.code] === true}
            aria-invalid={common['aria-invalid']}
            aria-describedby={common['aria-describedby']}
            onCheckedChange={(checked) => onAttribute(field.code, checked === true)}
          />
          <FieldLabel htmlFor={inputId}>{field.label}</FieldLabel>
          {error}
        </Field>
      );
    }
    if (field.type === 'enum') {
      return (
        <Field key={field.code} data-invalid={isInvalid}>
          {label}
          <NativeSelect
            {...common}
            value={typeof values[field.code] === 'string' ? String(values[field.code]) : ''}
            onChange={(event) => onAttribute(field.code, event.target.value || undefined)}
          >
            <option value="">{t.noChoice}</option>
            {(field.options ?? []).map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
          {error}
        </Field>
      );
    }
    if (field.type === 'integer' || field.type === 'number') {
      return (
        <Field key={field.code} data-invalid={isInvalid}>
          {label}
          <Input
            {...common}
            type="text"
            inputMode={field.type === 'integer' ? 'numeric' : 'decimal'}
            value={display(field.code)}
            onChange={(event) => {
              const text = event.target.value;
              setDrafts((prev) => ({ ...prev, [field.code]: text }));
              onAttribute(field.code, parseNumber(text));
            }}
            onBlur={() =>
              setDrafts((prev) =>
                Object.fromEntries(Object.entries(prev).filter(([c]) => c !== field.code)),
              )
            }
          />
          {error}
        </Field>
      );
    }
    return (
      <Field key={field.code} data-invalid={isInvalid}>
        {label}
        <Input
          {...common}
          type={field.type === 'date' ? 'date' : 'text'}
          value={typeof values[field.code] === 'string' ? String(values[field.code]) : ''}
          onChange={(event) =>
            onAttribute(field.code, event.target.value === '' ? undefined : event.target.value)
          }
        />
        {error}
      </Field>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {definitions.groups.map((group) => (
        <FieldSet key={group.code}>
          <FieldLegend>{group.label}</FieldLegend>
          {group.help ? <p className="text-muted-foreground text-sm">{group.help}</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">{group.fields.map(control)}</div>
          {group.features.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={t.features}>
              {group.features.map((feature) => {
                const featureId = `${id}-feature-${feature.code}`;
                return (
                  <Field key={feature.code} orientation="horizontal">
                    <Checkbox
                      id={featureId}
                      checked={features.includes(feature.code)}
                      onCheckedChange={() => onToggleFeature(feature.code)}
                    />
                    <FieldLabel htmlFor={featureId}>{feature.label}</FieldLabel>
                  </Field>
                );
              })}
            </div>
          ) : null}
        </FieldSet>
      ))}
    </div>
  );
}
