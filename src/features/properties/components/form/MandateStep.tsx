import { useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { es } from '@/lib/i18n/es';
import { ENABLED_OPERATIONS } from '../../operations';
import { fieldError, type StepProps } from './form-helpers';
import { FormSelect } from './FormSelect';
import { FormText } from './FormText';

const t = es.properties.form;

/** Paso 3: primer encargo (operación, tipo, fechas), precio de lista y condiciones privadas. */
export function MandateStep({ values, invalid, set }: StepProps) {
  const id = useId();
  const err = (field: Parameters<typeof fieldError>[1]) => fieldError(invalid, field);
  const text = (
    field:
      | 'startDate'
      | 'endDate'
      | 'listPrice'
      | 'visitInstructions'
      | 'memberNotes'
      | 'netPrice'
      | 'minPrice'
      | 'commissionValue'
      | 'ownerName'
      | 'ownerPhone'
      | 'ownerEmail',
    label: string,
    props: Partial<Parameters<typeof FormText>[0]> = {},
  ) => (
    <FormText
      id={`${id}-${field}`}
      label={label}
      value={values[field]}
      onChange={(value) => set(field, value)}
      error={err(field)}
      {...props}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormSelect
          id={`${id}-operation`}
          label={t.fields.operation}
          value={values.operation}
          onChange={(value) => set('operation', value)}
          options={ENABLED_OPERATIONS.map((value) => ({
            value,
            label: t.fields.operations[value],
          }))}
          error={err('operation')}
          required
        />
        <FormSelect
          id={`${id}-mandateType`}
          label={t.fields.mandateType}
          value={values.mandateType}
          onChange={(value) => set('mandateType', value)}
          options={(['exclusive', 'non_exclusive'] as const).map((value) => ({
            value,
            label: t.fields.mandateTypes[value],
          }))}
          placeholder={t.fields.mandateTypePlaceholder}
          error={err('mandateType')}
          required
        />
        {text('startDate', t.fields.startDate, { type: 'date', required: true })}
        {text('endDate', t.fields.endDate, { type: 'date', required: true })}
        <div className="sm:col-span-2">
          {text('listPrice', t.fields.listPrice, {
            inputMode: 'decimal',
            required: true,
            help: t.help.listPrice,
          })}
        </div>
        <div className="sm:col-span-2">
          {text('visitInstructions', t.fields.visitInstructions, { multiline: true })}
        </div>
        <div className="sm:col-span-2">
          {text('memberNotes', t.fields.memberNotes, { multiline: true })}
        </div>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-lg border p-4">
        <legend className="px-1 font-medium">{t.fields.privateTerms}</legend>
        <Field orientation="horizontal">
          <Checkbox
            id={`${id}-private`}
            checked={values.privateTermsOpen}
            aria-describedby={`${id}-private-help`}
            onCheckedChange={(checked) => set('privateTermsOpen', checked === true)}
          />
          <FieldLabel htmlFor={`${id}-private`}>{t.fields.privateTerms}</FieldLabel>
        </Field>
        <p id={`${id}-private-help`} className="text-muted-foreground text-sm">
          {t.fields.privateTermsHelp}
        </p>
        {values.privateTermsOpen ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {text('netPrice', t.fields.netPrice, { inputMode: 'decimal' })}
            {text('minPrice', t.fields.minPrice, { inputMode: 'decimal' })}
            <FormSelect
              id={`${id}-commissionKind`}
              label={t.fields.commissionKind}
              value={values.commissionKind}
              onChange={(value) => set('commissionKind', value)}
              options={(['percent', 'amount'] as const).map((value) => ({
                value,
                label: t.fields.commissionKinds[value],
              }))}
              error={null}
            />
            {text('commissionValue', t.fields.commissionValue, { inputMode: 'decimal' })}
            {text('ownerName', t.fields.ownerName, { autoComplete: 'off' })}
            {text('ownerPhone', t.fields.ownerPhone, { type: 'tel', inputMode: 'tel' })}
            {text('ownerEmail', t.fields.ownerEmail, { type: 'email', inputMode: 'email' })}
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}
