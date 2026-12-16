import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';
import { enforce } from '@/features/auth/session/enforce';
import { EditApplicationScreen } from '@/features/onboarding/screens/EditApplicationScreen';
import { assertCan, PermissionsProvider } from '@/lib/permissions';

export const Route = createFileRoute('/inmobiliaria-inactiva_/corregir')({
  beforeLoad: async ({ context, location }) => {
    const state = await enforce('agency-inactive', { context, location });
    if (state.status !== 'authenticated') throw new Error('Sesión no autenticada');
    assertCan(state.me, 'agency.update');
    return { me: state.me };
  },
  component: EditApplicationRoute,
});

function EditApplicationRoute() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();
  const onDone = useCallback(
    () => void router.navigate({ to: '/inmobiliaria-inactiva', replace: true }),
    [router],
  );
  return (
    <PermissionsProvider me={me}>
      <EditApplicationScreen
        onDone={onDone}
        onUnauthorized={() => {
          queryClient.clear();
          void router.navigate({
            to: '/iniciar-sesion',
            search: { redirect: '/inmobiliaria-inactiva/corregir' },
          });
        }}
      />
    </PermissionsProvider>
  );
}
