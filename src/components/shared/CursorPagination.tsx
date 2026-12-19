import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';

type Props = {
  /** Hay una página anterior en el historial, creada con «Siguiente». */
  canGoBack: boolean;
  /** La URL trae un cursor pero no sabemos cuál era la página anterior (enlace directo). */
  showFirst: boolean;
  nextCursor: string | null;
  disabled: boolean;
  onPrevious: () => void;
  onFirst: () => void;
  onNext: (cursor: string) => void;
};

const t = es.properties.search;

/** Paginación por cursor: solo se conoce la página siguiente; la anterior está en el historial. */
export function CursorPagination({
  canGoBack,
  showFirst,
  nextCursor,
  disabled,
  onPrevious,
  onFirst,
  onNext,
}: Props) {
  if (!canGoBack && !showFirst && !nextCursor) return null;
  return (
    <nav aria-label={t.pagination} className="flex justify-end gap-2">
      {canGoBack ? (
        <Button variant="outline" disabled={disabled} onClick={onPrevious}>
          {t.previous}
        </Button>
      ) : showFirst ? (
        <Button variant="outline" disabled={disabled} onClick={onFirst}>
          {t.first}
        </Button>
      ) : null}
      {nextCursor ? (
        <Button variant="outline" disabled={disabled} onClick={() => onNext(nextCursor)}>
          {t.next}
        </Button>
      ) : null}
    </nav>
  );
}
