import type { PropertyDetail } from './api/property-detail-schema';

export type Photo = PropertyDetail['media']['photos'][number];

/** URL de la variante más grande (`'max'`) o más pequeña (`'min'`); `null` si no hay ninguna. */
export function variantUrl(photo: Photo, size: 'min' | 'max'): string | null {
  const sorted = [...photo.variants].sort((a, b) => a.width - b.width);
  return (size === 'min' ? sorted[0] : sorted.at(-1))?.url ?? null;
}
