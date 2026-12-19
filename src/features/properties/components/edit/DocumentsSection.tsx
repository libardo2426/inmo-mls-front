import { DownloadIcon, Trash2Icon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { DataTable, type Column } from '@/components/shared/DataTable';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { DocumentUploadBody } from '@/lib/api/schemas';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { useDeleteDocument } from '../../hooks/useDeleteDocument';
import { useDownloadDocument } from '../../hooks/useDownloadDocument';
import { useUploadQueue, type UploadTarget } from '../../hooks/useUploadQueue';
import { propertyErrorText } from '../../messages';
import { FormSelect } from '../form/FormSelect';
import { UploadDropzone } from './UploadDropzone';

const t = es.properties.documentsEdit;
const d = es.properties.detail;
const u = es.properties.uploads;

type Doc = PropertyDetail['documents'][number];
type Kind = DocumentUploadBody['kind'];
type Visibility = 'agency' | 'property_agencies';

const KINDS = Object.keys(d.documents.kinds) as Kind[];
const VISIBILITIES: Visibility[] = ['agency', 'property_agencies'];

function DownloadButton({ doc, onError }: { doc: Doc; onError: (error: unknown) => void }) {
  const { download, isPending } = useDownloadDocument();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      aria-label={d.documents.downloadFor(doc.fileName)}
      onClick={() => {
        onError(null);
        download(doc.id, { onError });
      }}
    >
      <DownloadIcon aria-hidden="true" />
      {d.documents.download}
    </Button>
  );
}

/** Subida de documentos con tipo y visibilidad, lista con descarga y borrado según el servidor. */
export function DocumentsSection({ property }: { property: PropertyDetail }) {
  const id = useId();
  const formatDate = useFormatDate();
  const [kind, setKind] = useState<Kind>('other');
  const [visibility, setVisibility] = useState<Visibility>('agency');
  const [mandateId, setMandateId] = useState('');
  const [mandateMissing, setMandateMissing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState<Doc | null>(null);
  const remove = useDeleteDocument(property.id);

  const target = useMemo<UploadTarget>(
    () => ({
      kind: 'document',
      meta: { kind, visibility, ...(kind === 'mandate_support' ? { mandateId } : {}) },
    }),
    [kind, visibility, mandateId],
  );
  const queue = useUploadQueue(property.id, target);
  const myMandates = property.mandates.filter((mandate) => mandate.mine);

  const onFiles = (files: File[]) => {
    if (kind === 'mandate_support' && mandateId === '') {
      setMandateMissing(true);
      return;
    }
    setMandateMissing(false);
    queue.add(files);
  };

  const columns: Column<Doc>[] = [
    { id: 'name', header: d.documents.columns.name, cell: (doc) => doc.fileName },
    {
      id: 'kind',
      header: d.documents.columns.kind,
      cell: (doc) => d.documents.kinds[doc.kind],
    },
    {
      id: 'visibility',
      header: d.documents.columns.visibility,
      cell: (doc) => d.documents.visibility[doc.visibility],
    },
    { id: 'date', header: d.documents.columns.date, cell: (doc) => formatDate(doc.createdAt) },
    {
      id: 'actions',
      header: d.documents.columns.actions,
      cell: (doc) => (
        <div className="flex flex-wrap gap-2">
          <DownloadButton doc={doc} onError={setError} />
          {doc.allowedActions.remove ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t.deleteFor(doc.fileName)}
              onClick={() => {
                remove.reset();
                setDeleting(doc);
              }}
            >
              <Trash2Icon aria-hidden="true" />
              {t.delete}
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const pending = queue.items.filter((item) => item.status !== 'ready');

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby={`${id}-upload`} className="flex flex-col gap-4">
        <h3 id={`${id}-upload`} className="type-section-title">
          {t.title}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect
            id={`${id}-kind`}
            label={t.kind}
            value={kind}
            onChange={(value) => {
              setKind(value as Kind);
              setMandateMissing(false);
            }}
            options={KINDS.map((value) => ({ value, label: d.documents.kinds[value] }))}
            error={null}
          />
          <FormSelect
            id={`${id}-visibility`}
            label={t.visibility}
            value={visibility}
            onChange={(value) => setVisibility(value as Visibility)}
            options={VISIBILITIES.map((value) => ({
              value,
              label: d.documents.visibility[value],
            }))}
            error={null}
          />
          {kind === 'mandate_support' ? (
            <FormSelect
              id={`${id}-mandate`}
              label={t.mandate}
              value={mandateId}
              onChange={(value) => {
                setMandateId(value);
                setMandateMissing(false);
              }}
              options={myMandates.map((mandate) => ({
                value: mandate.id,
                label: t.mandateOption(
                  d.operations[mandate.operation],
                  d.mandates.types[mandate.type],
                  formatDate(mandate.startDate),
                ),
              }))}
              placeholder={t.mandatePlaceholder}
              error={mandateMissing ? t.mandateRequired : null}
              required
            />
          ) : null}
        </div>
        <p className="text-muted-foreground text-sm">{t.visibilityHelp[visibility]}</p>
        <UploadDropzone
          accept="application/pdf,image/jpeg,image/png"
          label={t.chooseFiles}
          onFiles={onFiles}
        />
        {pending.length > 0 ? (
          <ul aria-label={t.queueLabel} className="flex flex-col gap-2">
            {pending.map((item) => (
              <li
                key={item.key}
                className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{item.fileName}</span>
                <span>{u.status[item.status]}</span>
                {item.error ? <span className="text-destructive">{item.error}</span> : null}
                {item.status === 'failed' && !item.invalid ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => queue.retry(item.key)}
                  >
                    {u.retry}
                  </Button>
                ) : null}
                {item.status === 'failed' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => queue.dismiss(item.key)}
                  >
                    {u.dismiss}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {error !== null ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{propertyErrorText(error)}</AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={property.documents}
        getRowKey={(doc) => doc.id}
        caption={d.documents.caption}
        empty={{ title: t.empty }}
      />
      <ActionDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t.deleteTitle}
        description={t.deleteDescription}
        submitLabel={t.delete}
        cancelLabel={t.cancel}
        destructive
        isPending={remove.isPending}
        error={deleting ? remove.error : null}
        errorText={(err, seconds) => propertyErrorText(err, seconds)}
        onSubmit={() => {
          if (deleting) remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
        }}
      />
    </div>
  );
}
