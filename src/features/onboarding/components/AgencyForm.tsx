import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useCountdown } from '@/hooks/useCountdown';
import { registerAgencyBodySchema } from '@/lib/api/schemas';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { applicationError } from '../messages';
import {
  invalidFields,
  toRegisterBody,
  type AgencyFormField,
  type AgencyFormValues,
} from '../model';
import { MunicipalitySelect } from '@/lib/territory/MunicipalitySelect';

const t = es.onboarding.form;
const REQUIRED: AgencyFormField[] = [
  'tradeName',
  'legalName',
  'taxId',
  'officeName',
  'municipalityCode',
];

type Props = {
  initial: AgencyFormValues;
  initialMunicipalityLabel?: string | undefined;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (values: AgencyFormValues) => void;
};

/** Datos de la inmobiliaria y su sede principal; lo usan el registro y la corrección. */
export function AgencyForm({
  initial,
  initialMunicipalityLabel,
  submitLabel,
  pending,
  error,
  onSubmit,
}: Props) {
  const id = useId();
  const [values, setValues] = useState(initial);
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<AgencyFormField>>(new Set());
  const { remaining, start } = useCountdown();
  const alertRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) {
      start(error.retryAfterSeconds);
    }
    if (error) alertRef.current?.focus();
  }, [error, start]);

  useEffect(() => {
    if (invalid.size > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [invalid]);

  const waitOver = error instanceof ApiError && error.status === 429 && remaining === 0;
  const server = error && !waitOver ? applicationError(error) : null;

  const set = (field: AgencyFormField) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || remaining > 0) return;
    const fields = invalidFields(registerAgencyBodySchema.safeParse(toRegisterBody(values)));
    setInvalid(fields);
    if (fields.size === 0) onSubmit(values);
  }

  const errorFor = (field: AgencyFormField): string | null => {
    if (invalid.has(field)) {
      if (REQUIRED.includes(field) && values[field].trim() === '') return t.invalid.required;
      return field === 'email' ? t.invalid.email : t.invalid.generic;
    }
    return server?.field === field ? server.message : null;
  };

  const text = (
    field: AgencyFormField,
    label: string,
    props: { type?: string; autoComplete?: string } = {},
  ) => {
    const message = errorFor(field);
    const inputId = `${id}-${field}`;
    return (
      <Field data-invalid={message !== null}>
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
        <Input
          id={inputId}
          {...props}
          value={values[field]}
          aria-invalid={message !== null}
          aria-describedby={message ? `${inputId}-error` : undefined}
          onChange={(event) => set(field)(event.target.value)}
        />
        {message ? (
          <p id={`${inputId}-error`} role="alert" className="text-destructive text-sm">
            {message}
          </p>
        ) : null}
      </Field>
    );
  };

  const municipalityError = errorFor('municipalityCode');
  const municipalityId = `${id}-municipalityCode`;

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FieldGroup>
        {server && !server.field ? (
          <Alert variant="destructive" role="alert" ref={alertRef} tabIndex={-1}>
            <AlertDescription>{server.message}</AlertDescription>
          </Alert>
        ) : null}
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 font-semibold">{t.agencySection}</legend>
          {text('tradeName', t.tradeName, { autoComplete: 'organization' })}
          {text('legalName', t.legalName)}
          {text('taxId', t.taxId)}
          <div className="grid gap-4 sm:grid-cols-2">
            {text('email', t.email, { type: 'email' })}
            {text('phone', t.phone, { type: 'tel' })}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 font-semibold">{t.officeSection}</legend>
          {text('officeName', t.officeName)}
          <Field data-invalid={municipalityError !== null}>
            <FieldLabel htmlFor={municipalityId}>{t.municipality}</FieldLabel>
            <MunicipalitySelect
              id={municipalityId}
              label={pickedLabel ?? initialMunicipalityLabel ?? ''}
              invalid={municipalityError !== null}
              describedBy={municipalityError ? `${municipalityId}-error` : undefined}
              onSelect={(code, label) => {
                set('municipalityCode')(code);
                setPickedLabel(label);
              }}
            />
            {municipalityError ? (
              <p id={`${municipalityId}-error`} role="alert" className="text-destructive text-sm">
                {municipalityError}
              </p>
            ) : null}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('officeAddress', t.officeAddress)}
            {text('officePhone', t.officePhone, { type: 'tel' })}
          </div>
        </fieldset>
        <Button type="submit" disabled={pending || remaining > 0}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {submitLabel}
        </Button>
      </FieldGroup>
    </form>
  );
}
