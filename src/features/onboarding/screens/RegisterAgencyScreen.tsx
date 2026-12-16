import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { AgencyForm } from '../components/AgencyForm';
import { OnboardingLayout } from '../components/OnboardingLayout';
import { useOnboardingApi } from '../hooks/useOnboardingApi';
import { emptyValues, toRegisterBody, type AgencyFormValues } from '../model';

const t = es.onboarding.register;

type Props = {
  /** La sesión cambió (hay membresía nueva): la ruta descarta `/me` y va al estado. */
  onDone: () => void;
  onBack: () => void;
  onUnauthorized: () => void;
};

export function RegisterAgencyScreen({ onDone, onBack, onUnauthorized }: Props) {
  const api = useOnboardingApi();
  const submitting = useRef(false);
  const register = useMutation({
    mutationFn: (values: AgencyFormValues) => api.register(toRegisterBody(values)),
    onSuccess: (result) => {
      if (result.warnings.length === 0) onDone();
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      if (error.status === 401) onUnauthorized();
      else if (error.code === 'already_member') onDone();
    },
    onSettled: () => {
      submitting.current = false;
    },
  });

  if (register.data?.warnings.length) {
    return (
      <OnboardingLayout title={t.sentTitle}>
        <div className="flex flex-col gap-4">
          <Alert role="status">
            <AlertDescription>{t.tradeNameInUse}</AlertDescription>
          </Alert>
          <Button onClick={onDone}>{t.viewStatus}</Button>
        </div>
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout title={t.title} description={t.intro}>
      <div className="flex flex-col gap-3">
        <AgencyForm
          initial={emptyValues}
          submitLabel={t.submit}
          pending={register.isPending || register.isSuccess}
          error={register.error}
          onSubmit={(values) => {
            if (submitting.current) return;
            submitting.current = true;
            register.mutate(values);
          }}
        />
        <Button variant="ghost" disabled={register.isPending} onClick={onBack}>
          {t.back}
        </Button>
      </div>
    </OnboardingLayout>
  );
}
