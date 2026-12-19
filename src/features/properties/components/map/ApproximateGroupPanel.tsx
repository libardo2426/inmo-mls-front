import { Link } from '@tanstack/react-router';
import { XIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { PropertyListItem } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';

const m = es.properties.map;

/** Los inmuebles que comparten una ubicación aproximada: no se pueden separar sobre el mapa. */
export function ApproximateGroupPanel({
  items,
  onClose,
}: {
  items: PropertyListItem[];
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={m.groupTitle(items.length)}
      className="bg-background flex max-h-full w-72 flex-col gap-2 overflow-y-auto rounded-xl border p-3 shadow-md"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="type-section-title">{m.groupTitle(items.length)}</h2>
        <Button ref={close} size="icon" variant="ghost" aria-label={m.close} onClick={onClose}>
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <p className="type-data text-text-muted">{m.approximateNote}</p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to="/inmuebles/$propertyId"
              params={{ propertyId: item.id }}
              className="type-data hover:bg-muted focus-visible:ring-ring block rounded px-2 py-1 outline-none focus-visible:ring-2"
            >
              {item.uniqueIdentifier} ·{' '}
              {es.properties.types[item.propertyType as keyof typeof es.properties.types] ??
                item.propertyType}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
