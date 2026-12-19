import { SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';
import { formatBbox, type Bbox } from '../../geo';

const m = es.properties.map;

type Props = {
  /** El usuario movió o acercó el mapa desde la última búsqueda. */
  moved: boolean;
  /** Área visible actual; `null` mientras el mapa no ha cargado. */
  bounds: Bbox | null;
  hasZone: boolean;
  hiddenCount: number;
  onSearchArea: (bbox: string) => void;
  onClearArea: () => void;
};

/** Controles propios del mapa: nada se busca solo al mover el mapa. */
export function MapToolbar({
  moved,
  bounds,
  hasZone,
  hiddenCount,
  onSearchArea,
  onClearArea,
}: Props) {
  const bbox = moved && bounds ? formatBbox(bounds) : null;
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {bbox ? (
          <Button size="sm" onClick={() => onSearchArea(bbox)}>
            <SearchIcon aria-hidden="true" />
            {m.searchArea}
          </Button>
        ) : null}
        {hasZone ? (
          <Button size="sm" variant="outline" onClick={onClearArea}>
            <XIcon aria-hidden="true" />
            {m.clearArea}
          </Button>
        ) : null}
      </div>
      {moved && bounds && !bbox ? (
        <p role="status" className="type-data bg-background rounded px-2 py-1">
          {m.areaTooSmall}
        </p>
      ) : null}
      {hiddenCount > 0 ? (
        <p className="type-data bg-background text-text-muted rounded px-2 py-1">
          {m.hidden(hiddenCount)}
        </p>
      ) : null}
    </div>
  );
}
