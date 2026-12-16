import type { ReactNode } from 'react';
import { AuthCard } from '@/components/shared/AuthCard';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { es } from '@/lib/i18n/es';
import { LogoutButton } from '../components/LogoutButton';
import { useAuthNavigation } from '../hooks/useAuthNavigation';

const t = es.auth.noAccess;

/** Sesión sin membresía: registrar la inmobiliaria o continuar con una invitación (`invitation`). */
export function NoAccessPage({ invitation }: { invitation: ReactNode }) {
  const { go } = useAuthNavigation();
  return (
    <AuthCard title={t.title} description={t.help}>
      <div className="flex flex-col gap-5">
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">{t.register.title}</h2>
          <p className="text-text-muted text-sm">{t.register.help}</p>
          <Button onClick={() => go('/registrar-inmobiliaria')}>{t.register.action}</Button>
        </section>
        <Separator />
        {invitation}
        <Separator />
        <LogoutButton label={t.logout} variant="outline" />
      </div>
    </AuthCard>
  );
}
