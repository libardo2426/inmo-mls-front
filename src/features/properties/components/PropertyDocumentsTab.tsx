import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type Column } from '@/components/shared/DataTable';
import { Section } from '@/components/shared/Section';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useFormatDate, useFormatNumber } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../api/property-detail-schema';
import { useDownloadDocument } from '../hooks/useDownloadDocument';
import { propertyErrorText } from '../messages';

type PropertyDocument = PropertyDetail['documents'][number];

const t = es.properties.detail;
const lookup = (map: Record<string, string>, key: string) => map[key] ?? key;

function DownloadButton({
  document,
  onError,
}: {
  document: PropertyDocument;
  onError: (error: unknown) => void;
}) {
  const download = useDownloadDocument();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={download.isPending}
      aria-label={t.documents.downloadFor(document.fileName)}
      onClick={() => {
        onError(null);
        download.mutate(document.id, { onError });
      }}
    >
      <DownloadIcon aria-hidden="true" />
      {t.documents.download}
    </Button>
  );
}

/** Los documentos que devolvió el servidor, con descarga por el endpoint con control de acceso. */
export function PropertyDocumentsTab({ documents }: { documents: PropertyDocument[] }) {
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  const [error, setError] = useState<unknown>(null);

  const columns: Column<PropertyDocument>[] = [
    { id: 'name', header: t.documents.columns.name, cell: (d) => d.fileName },
    {
      id: 'kind',
      header: t.documents.columns.kind,
      cell: (d) => lookup(t.documents.kinds, d.kind),
    },
    {
      id: 'visibility',
      header: t.documents.columns.visibility,
      cell: (d) => lookup(t.documents.visibility, d.visibility),
    },
    {
      id: 'size',
      header: t.documents.columns.size,
      cell: (d) => `${formatNumber(Math.max(1, Math.round(d.size / 1024)))} KB`,
    },
    { id: 'date', header: t.documents.columns.date, cell: (d) => formatDate(d.createdAt) },
    {
      id: 'actions',
      header: t.documents.columns.actions,
      cell: (d) => <DownloadButton document={d} onError={setError} />,
    },
  ];

  return (
    <Section title={t.sections.documents}>
      {error !== null ? (
        <Alert variant="destructive" role="alert" className="mb-3">
          <AlertDescription>{propertyErrorText(error)}</AlertDescription>
        </Alert>
      ) : null}
      <DataTable
        columns={columns}
        rows={documents}
        getRowKey={(d) => d.id}
        caption={t.documents.caption}
        empty={{ title: t.documents.empty }}
      />
    </Section>
  );
}
