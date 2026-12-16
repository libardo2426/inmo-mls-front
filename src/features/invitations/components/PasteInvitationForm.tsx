import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { es } from '@/lib/i18n/es';
import { tokenFromLink } from '../link';
import { setInvitationToken } from '../token';

const t = es.invitations.paste;

/** Continúa una invitación a partir del enlace del correo. El token queda solo en memoria. */
export function PasteInvitationForm({ onToken }: { onToken: () => void }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const token = tokenFromLink(value);
    setInvalid(token === null);
    if (token === null) return;
    setInvitationToken(token);
    onToken();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <h2 className="font-semibold">{t.title}</h2>
      <Field data-invalid={invalid}>
        <FieldLabel htmlFor={id}>{t.label}</FieldLabel>
        <Input
          id={id}
          type="url"
          autoComplete="off"
          value={value}
          aria-invalid={invalid}
          aria-describedby={`${id}-help`}
          onChange={(event) => setValue(event.target.value)}
        />
        <p id={`${id}-help`} className="text-text-muted text-sm">
          {t.help}
        </p>
        {invalid ? (
          <p role="alert" className="text-destructive text-sm">
            {t.invalid}
          </p>
        ) : null}
      </Field>
      <Button type="submit" variant="outline">
        {t.submit}
      </Button>
    </form>
  );
}
