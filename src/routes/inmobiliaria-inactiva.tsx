import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { AgencyStatusPage } from '@/features/auth/screens/AgencyStatusPage';
import { enforce } from '@/features/auth/session/enforce';
import { ME_QUERY_KEY } from '@/features/auth/session/me';
import { LeaveAgencyDialog } from '@/features/members/components/LeaveAgencyDialog';
import { canLeaveAgency } from '@/features/members/terminate-rules';
import { ApplicationSection } from '@/features/onboarding/screens/ApplicationSection';
import { es } from '@/lib/i18n/es';
import { PermissionsProvider } from '@/lib/permissions';

export const Route = createFileRoute('/inmobiliaria-inactiva')({
  beforeLoad: async ({ context, location }) => {
    const state = await enforce('agency-inactive', { context, location });
    // `enforce` ya redirigió a quien no debe estar aquí; esto solo estrecha el tipo.
    if (state.status !== 'authenticated') throw new Error('Sesión no autenticada');
    return { me: state.me };
  },
  component: AgencyStatusRoute,
});

function AgencyStatusRoute() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  // «Dejar la inmobiliaria» vive en el menú del shell, al que aquí no se llega.
  const [leaving, setLeaving] = useState(false);
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }).then(() => router.invalidate());
  return (
    <PermissionsProvider me={me}>
      <AgencyStatusPage agencyStatus={me.membership?.agencyStatus ?? null}>
        <ApplicationSection
          onResubmitted={refresh}
          onUnauthorized={() => {
            queryClient.clear();
            void router.navigate({
              to: '/iniciar-sesion',
              search: { redirect: '/inmobiliaria-inactiva' },
            });
          }}
        />
        {canLeaveAgency(me) ? (
          <Button type="button" variant="outline" onClick={() => setLeaving(true)}>
            {es.members.leave.menu}
          </Button>
        ) : null}
        {leaving ? (
          <LeaveAgencyDialog
            open
            onOpenChange={setLeaving}
            onDone={() => {
              queryClient.removeQueries({ queryKey: ME_QUERY_KEY });
              void router.invalidate();
            }}
          />
        ) : null}
      </AgencyStatusPage>
    </PermissionsProvider>
  );
}
