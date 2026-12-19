import { Link } from '@tanstack/react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { es } from '@/lib/i18n/es';

const t = es.properties.edit.duplicates;

/** Aviso no bloqueante: el backend encontró inmuebles parecidos al recién registrado. */
export function DuplicatesAlert({ ids, onDismiss }: { ids: string[]; onDismiss: () => void }) {
  return (
    <Alert role="status">
      <AlertTitle>{t.title}</AlertTitle>
      <AlertDescription>
        <p>{t.description}</p>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {ids.map((id, index) => (
            <li key={id}>
              <Link to="/inmuebles/$propertyId" params={{ propertyId: id }} className="underline">
                {t.view(index + 1)}
              </Link>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onDismiss}>
          {t.dismiss}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
