import { ImageOffIcon } from 'lucide-react';
import { useState } from 'react';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../api/property-detail-schema';

type Photo = PropertyDetail['media']['photos'][number];

const t = es.properties.detail.gallery;

/** URL de la variante más grande (`'max'`) o más pequeña (`'min'`); `null` si no hay ninguna. */
export function variantUrl(photo: Photo, size: 'min' | 'max'): string | null {
  const sorted = [...photo.variants].sort((a, b) => a.width - b.width);
  return (size === 'min' ? sorted[0] : sorted.at(-1))?.url ?? null;
}

/** Una imagen firmada: si falta o ya caducó, se muestra el marcador «sin foto». */
export function SignedImage({
  url,
  alt,
  className,
}: {
  url: string | null;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) {
    return (
      <div
        className={`bg-muted text-muted-foreground flex flex-col items-center justify-center gap-1 text-xs ${className}`}
      >
        <ImageOffIcon aria-hidden="true" className="size-6" />
        <span>{es.properties.search.noPhoto}</span>
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      className={`object-cover ${className}`}
      onError={() => setFailed(url)}
    />
  );
}

/** Fotos del inmueble en el orden que da `position`, con miniaturas. */
export function PropertyGallery({ photos }: { photos: Photo[] }) {
  const [selected, setSelected] = useState(0);
  const ordered = [...photos].sort((a, b) => a.position - b.position);
  const index = Math.min(selected, Math.max(0, ordered.length - 1));
  const current = ordered[index];
  const total = ordered.length;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SignedImage
        url={current ? variantUrl(current, 'max') : null}
        alt={t.photo(index + 1, total)}
        className="aspect-[4/3] w-full rounded-xl"
      />
      {total > 1 ? (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {ordered.map((photo, i) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                aria-label={t.show(i + 1, total)}
                aria-current={i === index}
                onClick={() => setSelected(i)}
                className="focus-visible:ring-ring aria-[current=true]:ring-primary block overflow-hidden rounded-md outline-none focus-visible:ring-2 aria-[current=true]:ring-2"
              >
                <SignedImage url={variantUrl(photo, 'min')} alt="" className="size-16" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
