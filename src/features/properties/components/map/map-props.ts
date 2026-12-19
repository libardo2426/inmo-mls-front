import type { PropertyListItem } from '@/lib/api/schemas';
import type { PropertyFilters } from '../../model';

export type PropertyMapProps = {
  items: PropertyListItem[];
  filters: PropertyFilters;
  highlightedId: string | null;
  onHighlight: (id: string | null) => void;
  /** Texto `minLon,minLat,maxLon,maxLat` ya formateado. */
  onSearchArea: (bbox: string) => void;
  onSearchNear: (near: string, radiusM: number) => void;
  onClearArea: () => void;
  onShowList: () => void;
};
