import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { mediaLinksBodySchema, type MediaLinksBody } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { FormSelect } from '../form/FormSelect';
import { FormText } from '../form/FormText';

const t = es.properties.media.links;
const MAX_LINKS = 10;

type Row = { kind: 'video' | 'virtual_tour'; url: string };

const isHttps = (url: string) => {
  try {
    return new URL(url.trim()).protocol === 'https:';
  } catch {
    return false;
  }
};

type Props = {
  links: Row[];
  pending: boolean;
  saved: boolean;
  error: string | null;
  onSave: (body: MediaLinksBody) => void;
  onChange: () => void;
};

/** Hasta 10 enlaces de video o recorrido virtual; solo `https`. */
export function MediaLinksForm({ links, pending, saved, error, onSave, onChange }: Props) {
  const id = useId();
  const [rows, setRows] = useState<Row[]>(links);
  const [invalid, setInvalid] = useState<ReadonlySet<number>>(new Set());

  const change = (next: Row[]) => {
    setRows(next);
    setInvalid(new Set());
    onChange();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const bad = new Set(rows.flatMap((row, i) => (isHttps(row.url) ? [] : [i])));
    setInvalid(bad);
    if (bad.size > 0) return;
    const body = { links: rows.map((row) => ({ kind: row.kind, url: row.url.trim() })) };
    if (mediaLinksBodySchema.safeParse(body).success) onSave(body);
  };

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
      <div>
        <h3 id={`${id}-title`} className="type-section-title">
          {t.title}
        </h3>
        <p className="text-muted-foreground text-sm">{t.description}</p>
      </div>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {rows.length === 0 ? <p className="text-muted-foreground text-sm">{t.empty}</p> : null}
        {rows.map((row, index) => (
          <fieldset key={index} className="grid items-end gap-3 sm:grid-cols-[12rem_1fr_auto]">
            <legend className="sr-only">{`${t.title} ${index + 1}`}</legend>
            <FormSelect
              id={`${id}-kind-${index}`}
              label={t.kind}
              value={row.kind}
              onChange={(kind) =>
                change(rows.map((r, i) => (i === index ? { ...r, kind: kind as Row['kind'] } : r)))
              }
              options={(['video', 'virtual_tour'] as const).map((value) => ({
                value,
                label: t.kinds[value],
              }))}
              error={null}
            />
            <FormText
              id={`${id}-url-${index}`}
              label={t.url}
              value={row.url}
              onChange={(url) => change(rows.map((r, i) => (i === index ? { ...r, url } : r)))}
              error={invalid.has(index) ? t.invalidUrl : null}
              inputMode="text"
              type="url"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t.remove}
              onClick={() => change(rows.filter((_, i) => i !== index))}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          </fieldset>
        ))}
        {error ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm">
            {t.saved}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={rows.length >= MAX_LINKS}
            onClick={() => change([...rows, { kind: 'video', url: '' }])}
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            {t.add}
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {t.save}
          </Button>
        </div>
      </form>
    </section>
  );
}
