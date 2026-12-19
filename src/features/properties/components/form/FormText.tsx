import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  help?: string;
  type?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email';
  required?: boolean;
  readOnly?: boolean;
  multiline?: boolean;
  maxLength?: number;
  autoComplete?: string;
};

/** Campo de texto del asistente: etiqueta, ayuda opcional y error enlazados con `aria-*`. */
export function FormText({
  id,
  label,
  value,
  onChange,
  error,
  help,
  type = 'text',
  inputMode,
  required,
  readOnly,
  multiline,
  maxLength,
  autoComplete,
}: Props) {
  const describedBy = [help ? `${id}-help` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ');
  const common = {
    id,
    value,
    required,
    readOnly,
    maxLength,
    'aria-invalid': error !== null || undefined,
    'aria-describedby': describedBy || undefined,
  };
  return (
    <Field data-invalid={error !== null}>
      <FieldLabel htmlFor={id}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </FieldLabel>
      {multiline ? (
        <Textarea {...common} rows={3} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Input
          {...common}
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {help ? (
        <p id={`${id}-help`} className="text-muted-foreground text-sm">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </Field>
  );
}
