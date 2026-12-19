import type { PropertyMapProps } from './map-props';

/** Mapa de inmuebles (se completa en la Tarea 4). */
export default function PropertyMap({ items }: PropertyMapProps) {
  return <div data-count={items.length} />;
}
