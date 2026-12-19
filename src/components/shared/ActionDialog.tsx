import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCountdown } from '@/hooks/useCountdown';
import { ApiError } from '@/lib/http';
import { matchesName } from '@/lib/text/matches-name';

export type ActionDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  cancelLabel: string;
  destructive?: boolean | undefined;
  notice?: string | undefined;
  /** Texto obligatorio (motivo o nota). Sin él, el diálogo es una confirmación simple. */
  text?: { label: string; help: string; max: number } | undefined;
  /** Exige además escribir este nombre. */
  confirmName?: { label: string; expected: string } | undefined;
  isPending: boolean;
  error: unknown;
  /** Mensaje para `error`; `null` = no mostrar (lo maneja quien llama). */
  errorText: (error: unknown, waitingSeconds: number) => string | null;
  /** Campos propios de la acción (p. ej. precio y fecha); se muestran tras el aviso. */
  children?: ReactNode;
  /** Bloquea el envío por una razón de quien llama (p. ej. falta un dato obligatorio). */
  submitDisabled?: boolean | undefined;
  /** Recibe el texto recortado; `''` si no hay campo. */
  onSubmit: (text: string) => void;
};

/** Diálogo de una acción con motivo o nota, confirmación por nombre opcional y espera por 429. */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  cancelLabel,
  destructive = false,
  notice,
  text,
  confirmName,
  children,
  submitDisabled = false,
  isPending,
  error,
  errorText,
  onSubmit,
}: ActionDialogProps) {
  const id = useId();
  const { remaining, start } = useCountdown();
  const [value, setValue] = useState('');
  const [typedName, setTypedName] = useState('');
  // Sin `DialogTrigger`, Radix no devuelve el foco: se guarda quién lo tenía al abrir.
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  useEffect(() => {
    if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) {
      start(error.retryAfterSeconds);
    }
  }, [error, start]);

  const trimmed = value.trim();
  const textOk = !text || (trimmed.length > 0 && trimmed.length <= text.max);
  const nameOk = !confirmName || matchesName(typedName, confirmName.expected);
  const canSubmit = textOk && nameOk && !submitDisabled && !isPending && remaining === 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) onSubmit(text ? trimmed : '');
  };

  // Terminada la espera de un 429, el aviso de «espere N s» ya no es cierto.
  const waitOver =
    error instanceof ApiError &&
    error.status === 429 &&
    Boolean(error.retryAfterSeconds) &&
    remaining === 0;
  const message =
    error === null || error === undefined || waitOver ? null : errorText(error, remaining);

  return (
    <Dialog open={open} onOpenChange={(next) => (isPending ? undefined : onOpenChange(next))}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener?.focus();
        }}
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {notice ? <p className="text-muted-foreground text-sm">{notice}</p> : null}
          {children}
          {text ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-text`}>{text.label}</Label>
              <Textarea
                id={`${id}-text`}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                aria-describedby={`${id}-help`}
              />
              <p id={`${id}-help`} className="text-muted-foreground text-xs">
                {text.help}
              </p>
            </div>
          ) : null}
          {confirmName ? (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-name`}>{confirmName.label}</Label>
              <Input
                id={`${id}-name`}
                value={typedName}
                autoComplete="off"
                onChange={(event) => setTypedName(event.target.value)}
              />
            </div>
          ) : null}
          {message ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={!canSubmit}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
