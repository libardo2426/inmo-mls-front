import { FlagIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCountdown } from '@/hooks/useCountdown';
import { createReportBodySchema } from '@/lib/api/schemas';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useReportProperty } from '../hooks/useReportProperty';
import { propertyErrorText } from '../messages';

const t = es.properties.report;
const reasons = createReportBodySchema.shape.reason.options;

function ReportForm({
  propertyId,
  onClose,
  onDone,
}: {
  propertyId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const report = useReportProperty(propertyId);
  const { remaining, start } = useCountdown();
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [related, setRelated] = useState('');

  const error = report.error;
  useEffect(() => {
    if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) {
      start(error.retryAfterSeconds);
    }
  }, [error, start]);

  const isDuplicate = reason === 'duplicate';
  const relatedId = related.trim();
  const parsed = createReportBodySchema.safeParse({
    reason,
    message: message.trim(),
    ...(isDuplicate && relatedId ? { relatedPropertyId: relatedId } : {}),
  });
  const relatedInvalid =
    isDuplicate &&
    relatedId !== '' &&
    !createReportBodySchema.shape.relatedPropertyId.safeParse(relatedId).success;
  const canSubmit = parsed.success && !report.isPending && remaining === 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (parsed.success && canSubmit) report.mutate(parsed.data, { onSuccess: onDone });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t.title}</DialogTitle>
        <DialogDescription>{t.description}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label id={`${id}-reason-label`} htmlFor={`${id}-reason`}>
          {t.reason}
        </Label>
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger
            id={`${id}-reason`}
            aria-labelledby={`${id}-reason-label`}
            className="w-full"
          >
            <SelectValue placeholder={t.reasonPlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {reasons.map((value) => (
              <SelectItem key={value} value={value}>
                {t.reasons[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-message`}>{t.message}</Label>
        <Textarea
          id={`${id}-message`}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          aria-describedby={`${id}-help`}
        />
        <p id={`${id}-help`} className="text-muted-foreground text-xs">
          {t.messageHelp}
        </p>
      </div>
      {isDuplicate ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-related`}>{t.related}</Label>
          <Input
            id={`${id}-related`}
            value={related}
            autoComplete="off"
            aria-invalid={relatedInvalid}
            aria-describedby={relatedInvalid ? `${id}-related-error` : undefined}
            onChange={(event) => setRelated(event.target.value)}
          />
          {relatedInvalid ? (
            <p id={`${id}-related-error`} className="text-destructive text-xs">
              {t.relatedInvalid}
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{propertyErrorText(error, remaining)}</AlertDescription>
        </Alert>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={report.isPending} onClick={onClose}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          {t.submit}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Botón «Reportar ficha» con su diálogo. Quien lo pinta decide si corresponde mostrarlo. */
export function ReportPropertyDialog({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  // Sin `DialogTrigger`, Radix no devuelve el foco: se le devuelve al botón que abre.
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        ref={opener}
        variant="outline"
        onClick={() => {
          setDone(false);
          setOpen(true);
        }}
      >
        <FlagIcon aria-hidden="true" />
        {t.open}
      </Button>
      {done ? (
        <p role="status" className="type-data">
          {t.done}
        </p>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
        >
          <ReportForm
            propertyId={propertyId}
            onClose={() => setOpen(false)}
            onDone={() => {
              setOpen(false);
              setDone(true);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
