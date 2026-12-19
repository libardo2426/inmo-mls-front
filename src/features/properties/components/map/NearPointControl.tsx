import { CrosshairIcon, LocateFixedIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { es } from '@/lib/i18n/es';
import { DEFAULT_RADIUS, formatNear, RADII, type NearPoint } from '../../geo';

const n = es.properties.map.near;

type Props = {
  /** Modo «elegir un punto»: el siguiente clic en el mapa lo fija. */
  active: boolean;
  point: NearPoint | null;
  onActiveChange: (active: boolean) => void;
  onSearchNear: (near: string, radiusM: number) => void;
};

/** Búsqueda por radio: un punto del mapa o la ubicación del navegador, con un radio de 500 m a 10 km. */
export function NearPointControl({ active, point, onActiveChange, onSearchNear }: Props) {
  const [radiusM, setRadiusM] = useState<number>(DEFAULT_RADIUS);
  const [problem, setProblem] = useState<'locating' | 'denied' | 'unavailable' | null>(null);

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setProblem('unavailable');
      return;
    }
    setProblem('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setProblem(null);
        onSearchNear(formatNear({ lat: coords.latitude, lon: coords.longitude }), radiusM);
      },
      () => setProblem('denied'),
    );
  };

  if (!active) {
    return (
      <Button size="sm" variant="outline" onClick={() => onActiveChange(true)}>
        <CrosshairIcon aria-hidden="true" />
        {n.start}
      </Button>
    );
  }
  const label = 'near-radius';
  return (
    <div className="bg-background flex w-64 flex-col gap-2 rounded-xl border p-3 shadow-md">
      <p className="type-data">{n.hint}</p>
      {point ? (
        <p className="type-data text-text-muted">
          {n.chosen(String(Number(point.lat.toFixed(5))), String(Number(point.lon.toFixed(5))))}
        </p>
      ) : null}
      <label htmlFor={label} className="type-label">
        {n.radius}
      </label>
      <NativeSelect
        id={label}
        value={radiusM}
        onChange={(event) => setRadiusM(Number(event.target.value))}
      >
        {RADII.map((radius) => (
          <option key={radius} value={radius}>
            {n.radiusOption(radius)}
          </option>
        ))}
      </NativeSelect>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!point}
          onClick={() => point && onSearchNear(formatNear(point), radiusM)}
        >
          {n.search}
        </Button>
        <Button size="sm" variant="outline" onClick={useMyLocation}>
          <LocateFixedIcon aria-hidden="true" />
          {n.useLocation}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onActiveChange(false)}>
          {n.cancel}
        </Button>
      </div>
      {problem === 'locating' ? (
        <p role="status" className="type-data text-text-muted">
          {n.locating}
        </p>
      ) : problem ? (
        <p role="alert" className="type-data text-destructive">
          {problem === 'denied' ? n.denied : n.unavailable}
        </p>
      ) : null}
    </div>
  );
}
