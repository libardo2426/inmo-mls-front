import { createFileRoute } from '@tanstack/react-router';
import { HomePage } from '@/features/auth/screens/HomePage';
import { MetricsPanel } from '@/features/moderation/components/MetricsPanel';
import { can, useMe } from '@/lib/permissions';

export const Route = createFileRoute('/_protegido/')({
  component: HomeRoute,
});

function HomeRoute() {
  const me = useMe();
  return <HomePage>{can(me, 'moderation.read', 'network') ? <MetricsPanel /> : null}</HomePage>;
}
