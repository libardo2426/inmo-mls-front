import { createFileRoute, useRouter } from '@tanstack/react-router';
import { NoAccessPage } from '@/features/auth/screens/NoAccessPage';
import { enforce } from '@/features/auth/session/enforce';
import { PasteInvitationForm } from '@/features/invitations/components/PasteInvitationForm';

export const Route = createFileRoute('/sin-acceso')({
  beforeLoad: ({ context, location }) => enforce('no-access', { context, location }),
  component: NoAccessRoute,
});

function NoAccessRoute() {
  const router = useRouter();
  return (
    <NoAccessPage
      invitation={
        <PasteInvitationForm
          onToken={() => void router.navigate({ to: '/invitaciones/aceptar' })}
        />
      }
    />
  );
}
