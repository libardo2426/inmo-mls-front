import { useState } from 'react';
import type { PropertyMapProps } from '@/features/properties/components/map/map-props';

/**
 * Doble de `PropertyMap` para jsdom (sin WebGL): expone con botones lo que el mapa real hace con
 * gestos (mover y buscar, fijar un punto, quitar la zona, resaltar un marcador).
 */
export default function PropertyMapDouble({
  items,
  highlightedId,
  onHighlight,
  onSearchArea,
  onSearchNear,
  onClearArea,
  onShowList,
}: PropertyMapProps) {
  const [failure, setFailure] = useState<Error | null>(null);
  // Como el mapa real: un fallo del estilo o de WebGL se lanza al render para que lo recoja la frontera.
  if (failure) throw failure;
  return (
    <div
      role="region"
      aria-label="Mapa de inmuebles (doble)"
      data-highlighted={highlightedId ?? ''}
    >
      <button type="button" onClick={() => onSearchArea('-75.5,6.1,-75.4,6.3')}>
        doble: buscar zona
      </button>
      <button type="button" onClick={() => onSearchNear('6.2,-75.5', 2000)}>
        doble: cerca de un punto
      </button>
      <button type="button" onClick={onClearArea}>
        doble: quitar zona
      </button>
      <button type="button" onClick={() => setFailure(new Error('sin WebGL'))}>
        doble: fallo
      </button>
      <button type="button" onClick={onShowList}>
        doble: ver lista
      </button>
      {items.map((item) => (
        <button key={item.id} type="button" onClick={() => onHighlight(item.id)}>
          marcador {item.uniqueIdentifier}
        </button>
      ))}
    </div>
  );
}
