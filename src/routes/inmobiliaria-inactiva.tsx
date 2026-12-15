import { createFileRoute } from '@tanstack/react-router';
import { AgencyStatusPage } from '@/features/auth/screens/AgencyStatusPage';
import { enforce } from '@/features/auth/session/enforce';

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
  return <AgencyStatusPage agencyStatus={me.membership?.agencyStatus ?? null} />;
}
