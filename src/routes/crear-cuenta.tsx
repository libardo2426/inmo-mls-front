import { createFileRoute } from '@tanstack/react-router';
import { SignUpPage } from '@/features/auth/screens/SignUpPage';
import { enforce } from '@/features/auth/session/enforce';

export const Route = createFileRoute('/crear-cuenta')({
  beforeLoad: ({ context, location }) => enforce('public-only', { context, location }),
  component: SignUpPage,
});
