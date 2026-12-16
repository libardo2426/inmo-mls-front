import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { es } from '@/lib/i18n/es';

type Props = { title: string; description?: string; children: ReactNode };

/** Tarjeta ancha para los formularios de onboarding, fuera del shell; un único `h1`. */
export function OnboardingLayout({ title, description, children }: Props) {
  return (
    <main className="flex min-h-svh items-start justify-center p-4 sm:items-center">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <p className="text-muted-foreground text-sm font-medium">{es.app.name}</p>
          <h1 className="text-lg font-semibold">{title}</h1>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}
