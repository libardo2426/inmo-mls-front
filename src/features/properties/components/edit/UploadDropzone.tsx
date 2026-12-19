import { UploadIcon } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';

const t = es.properties.media;

type Props = {
  accept: string;
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  /** Texto del botón; por defecto «Elegir archivos». */
  label?: string;
};

/** Zona para soltar archivos y botón «Elegir archivos» (un `input[type=file]` dentro de su `label`). */
export function UploadDropzone({ accept, onFiles, multiple = true, label = t.chooseFiles }: Props) {
  const [over, setOver] = useState(false);
  const stop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div
      onDragEnter={(event) => {
        stop(event);
        setOver(true);
      }}
      onDragOver={stop}
      onDragLeave={(event) => {
        stop(event);
        setOver(false);
      }}
      onDrop={(event) => {
        stop(event);
        setOver(false);
        onFiles(Array.from(event.dataTransfer.files));
      }}
      className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-6 text-center ${
        over ? 'border-primary bg-muted' : ''
      }`}
    >
      <UploadIcon aria-hidden="true" className="text-muted-foreground size-6" />
      <p className="text-muted-foreground text-sm">{t.dropHint}</p>
      <label
        className={`${buttonVariants({ variant: 'outline' })} focus-within:ring-ring/50 cursor-pointer focus-within:ring-3`}
      >
        {label}
        <input
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          onChange={(event) => {
            onFiles(Array.from(event.target.files ?? []));
            // Permite volver a elegir el mismo archivo después de un error.
            event.target.value = '';
          }}
        />
      </label>
    </div>
  );
}
