import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { enforce } from '@/features/auth/session/enforce';
import { ME_QUERY_KEY } from '@/features/auth/session/me';
import { RegisterAgencyScreen } from '@/features/onboarding/screens/RegisterAgencyScreen';

export const Route = createFileRoute('/registrar-inmobiliaria')({
  beforeLoad: ({ context, location }) => enforce('no-access', { context, location }),
  component: RegisterAgencyRoute,
});

function RegisterAgencyRoute() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return (
    <RegisterAgencyScreen
      onDone={() => {
        // Ahora hay membresía: se descarta `/me` y las guardas deciden con la respuesta nueva.
        queryClient.removeQueries({ queryKey: ME_QUERY_KEY });
        void router.navigate({ to: '/inmobiliaria-inactiva', replace: true });
      }}
      onBack={() => void router.navigate({ to: '/sin-acceso' })}
      onUnauthorized={() => {
        queryClient.removeQueries({ queryKey: ME_QUERY_KEY });
        void router.navigate({
          to: '/iniciar-sesion',
          search: { redirect: '/registrar-inmobiliaria' },
        });
      }}
    />
  );
}
