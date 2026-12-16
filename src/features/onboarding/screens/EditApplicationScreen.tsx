import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import { AgencyForm } from '../components/AgencyForm';
import { OnboardingLayout } from '../components/OnboardingLayout';
import { applicationKey, useMyApplication } from '../hooks/useMyApplication';
import { useOnboardingApi } from '../hooks/useOnboardingApi';
import { fromApplication, toUpdateBody, type AgencyFormValues } from '../model';

const t = es.onboarding.edit;

type Props = { onDone: () => void; onUnauthorized: () => void };

export function EditApplicationScreen({ onDone, onUnauthorized }: Props) {
  const agencyId = useMe().membership?.agencyId ?? '';
  const api = useOnboardingApi();
  const queryClient = useQueryClient();
  const application = useMyApplication(agencyId, agencyId !== '');
  const location = useTerritoryName(application.data?.mainOffice.territorialUnitCode);
  const submitting = useRef(false);

  const save = useMutation({
    mutationFn: async (values: AgencyFormValues) => {
      if (!application.data) return;
      const body = toUpdateBody(fromApplication(application.data), values);
      if (Object.keys(body).length > 0) await api.update(agencyId, body);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: applicationKey(agencyId) });
      onDone();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) onUnauthorized();
    },
    onSettled: () => {
      submitting.current = false;
    },
  });

  // Solo se corrige una solicitud devuelta; en cualquier otro estado se vuelve a su pantalla.
  const notEditable =
    agencyId === '' ||
    (application.data !== undefined && application.data.status !== 'changes_requested');
  useEffect(() => {
    if (notEditable) onDone();
  }, [notEditable, onDone]);

  if (notEditable) return null;
  return (
    <OnboardingLayout title={t.title} description={t.intro}>
      {application.isPending ? (
        <p role="status" className="type-data flex items-center gap-2">
          <Spinner /> {es.onboarding.application.loading}
        </p>
      ) : application.isError ? (
        <div className="flex flex-col gap-3">
          <Alert variant="destructive" role="alert">
            <AlertDescription>{es.onboarding.application.error}</AlertDescription>
          </Alert>
          <Button variant="outline" onClick={() => void application.refetch()}>
            {es.states.retry}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <AgencyForm
            initial={fromApplication(application.data)}
            initialMunicipalityLabel={location.label}
            submitLabel={t.submit}
            pending={save.isPending}
            error={save.error}
            onSubmit={(values) => {
              if (submitting.current) return;
              submitting.current = true;
              save.mutate(values);
            }}
          />
          <Button variant="ghost" disabled={save.isPending} onClick={onDone}>
            {t.back}
          </Button>
        </div>
      )}
    </OnboardingLayout>
  );
}
