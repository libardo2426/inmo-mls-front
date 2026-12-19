import { useId, useMemo, useState } from 'react';
import { ActionDialog } from '@/components/shared/ActionDialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { useMediaMutations } from '../../hooks/useMediaMutations';
import { useUploadQueue, type UploadTarget } from '../../hooks/useUploadQueue';
import { propertyErrorText } from '../../messages';
import type { Photo } from '../../media';
import type { MediaKind } from '../../api/uploads-api';
import { MediaLinksForm } from './MediaLinksForm';
import { SortableMediaGrid } from './SortableMediaGrid';
import { UploadDropzone } from './UploadDropzone';

const t = es.properties.media;
const u = es.properties.uploads;

type QueueRow = {
  key: string;
  name: string;
  status: string;
  error?: string | undefined;
  serverId?: string | undefined;
  retry?: (() => void) | undefined;
  dismiss: () => void;
  removable: boolean;
};

function MediaKindBlock({ property, kind }: { property: PropertyDetail; kind: MediaKind }) {
  const headingId = useId();
  const target = useMemo<UploadTarget>(() => ({ kind: 'media', mediaKind: kind }), [kind]);
  const queue = useUploadQueue(property.id, target);
  const { reorder, remove } = useMediaMutations(property.id);
  const [override, setOverride] = useState<string[] | null>(null);
  const [reorderFailed, setReorderFailed] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [rowError, setRowError] = useState<unknown>(null);

  const photos: Photo[] = kind === 'photo' ? property.media.photos : property.media.floorPlans;
  const sorted = [...photos].sort((a, b) => a.position - b.position);
  const shown = override
    ? override.flatMap((id) => sorted.filter((photo) => photo.id === id))
    : sorted;

  const onReorder = (ids: string[]) => {
    if (ids.join() === shown.map((photo) => photo.id).join()) return;
    setOverride(ids);
    setReorderFailed(false);
    reorder.mutate(
      { kind, mediaIds: ids },
      {
        onSuccess: () => setOverride(null),
        onError: () => {
          setOverride(null);
          setReorderFailed(true);
        },
      },
    );
  };

  // Archivos de esta sesión que aún no terminaron, más los que el servidor tiene pendientes.
  const inQueue = new Set(queue.items.flatMap((item) => (item.serverId ? [item.serverId] : [])));
  const rows: QueueRow[] = [
    ...queue.items
      .filter((item) => item.status !== 'ready')
      .map((item) => ({
        key: item.key,
        name: item.fileName,
        status: u.status[item.status],
        error: item.error,
        serverId: item.serverId,
        retry: item.status === 'failed' && !item.invalid ? () => queue.retry(item.key) : undefined,
        dismiss: () => queue.dismiss(item.key),
        removable: item.status === 'rejected' || item.status === 'failed',
      })),
    ...property.media.pending.flatMap((item): QueueRow[] => {
      // `ready` ya salió de `pending[]` y aparece en la rejilla.
      if (item.kind !== kind || inQueue.has(item.id) || item.status === 'ready') return [];
      return [
        {
          key: item.id,
          name: item.id,
          status: t.pendingStatus[item.status],
          serverId: item.id,
          dismiss: () => undefined,
          removable: item.status === 'rejected' || item.status === 'pending',
        },
      ];
    }),
  ];

  const removeRow = (row: QueueRow) => {
    if (!row.serverId) return row.dismiss();
    setRowError(null);
    remove.reset();
    remove.mutate(row.serverId, { onSuccess: row.dismiss, onError: setRowError });
  };

  const heading = kind === 'photo' ? t.photos : t.floorPlans;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="type-section-title">
        {heading}
      </h3>
      {rowError !== null ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{propertyErrorText(rowError, 0)}</AlertDescription>
        </Alert>
      ) : null}
      {reorderFailed ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t.reorderError}</AlertDescription>
        </Alert>
      ) : null}
      {shown.length > 0 ? (
        <SortableMediaGrid
          items={shown}
          label={heading}
          altFor={kind === 'photo' ? t.photoAlt : t.planAlt}
          onReorder={onReorder}
          onDelete={(id) => {
            remove.reset();
            setRowError(null);
            setDeleting(id);
          }}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t.empty}</p>
      )}
      {rows.length > 0 ? (
        <ul aria-label={t.queueLabel} className="flex flex-col gap-2">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span>{row.status}</span>
              {row.error ? <span className="text-destructive">{row.error}</span> : null}
              {row.retry ? (
                <Button type="button" size="sm" variant="outline" onClick={row.retry}>
                  {u.retry}
                </Button>
              ) : null}
              {row.removable ? (
                <Button type="button" size="sm" variant="outline" onClick={() => removeRow(row)}>
                  {t.remove}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <UploadDropzone accept="image/jpeg,image/png,image/webp" onFiles={queue.add} />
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
        errorText={(error, seconds) => propertyErrorText(error, seconds)}
        onSubmit={() => {
          if (deleting) remove.mutate(deleting, { onSuccess: () => setDeleting(null) });
        }}
      />
    </section>
  );
}

/** Fotos y planos (subida, orden, borrado), contador para publicar y enlaces de video o recorrido. */
export function MediaSection({ property }: { property: PropertyDetail }) {
  const { setLinks } = useMediaMutations(property.id);
  const [linksSaved, setLinksSaved] = useState(false);
  const { current, min, met } = property.media.photoRequirement;
  return (
    <div className="flex flex-col gap-8">
      <p role="status" className="text-sm font-medium">
        {met ? t.counterMet : t.counter(current, min)}
      </p>
      <MediaKindBlock property={property} kind="photo" />
      <MediaKindBlock property={property} kind="floor_plan" />
      <MediaLinksForm
        links={property.media.links}
        pending={setLinks.isPending}
        saved={linksSaved}
        error={setLinks.isError ? propertyErrorText(setLinks.error, 0) : null}
        onChange={() => setLinksSaved(false)}
        onSave={(body) => setLinks.mutate(body, { onSuccess: () => setLinksSaved(true) })}
      />
    </div>
  );
}
