import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { es } from '@/lib/i18n/es';
import { AuthCard } from '@/components/shared/AuthCard';
import { LogoutButton } from '../components/LogoutButton';
import { ME_QUERY_KEY } from '../session/me';

type AgencyStatusPageProps = {
  agencyStatus: string | null;
  /** Detalle y acciones de la solicitud; lo aporta la ruta para no importar entre features. */
  children?: ReactNode;
};

type StatusCopy = { label: string; help: string };

function copyFor(agencyStatus: string | null): StatusCopy {
  const known: Record<string, StatusCopy> = es.auth.agencyStatus.statuses;
  return (agencyStatus ? known[agencyStatus] : undefined) ?? es.auth.agencyStatus.generic;
}

/**
 * Estado de la inmobiliaria cuando el servidor responde 403 `agency_not_active`. El estado
 * sale de `/me`; «Volver a intentar» lo vuelve a pedir y la guarda de la ruta decide si ya
 * puede entrar.
 */
export function AgencyStatusPage({ agencyStatus, children }: AgencyStatusPageProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const copy = copyFor(agencyStatus);

  async function retry() {
    if (running.current) return;
    running.current = true;
    setPending(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      await router.invalidate();
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  return (
    <AuthCard title={es.auth.agencyStatus.title} description={copy.help}>
      <FieldGroup>
        <p className="text-sm font-medium">{copy.label}</p>
        {children}
        <Button type="button" disabled={pending} onClick={() => void retry()}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {es.auth.agencyStatus.retry}
        </Button>
        <LogoutButton label={es.auth.agencyStatus.logout} />
      </FieldGroup>
    </AuthCard>
  );
}
