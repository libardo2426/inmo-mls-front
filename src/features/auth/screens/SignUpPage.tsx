import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { AuthCard } from '@/components/shared/AuthCard';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useCountdown } from '@/hooks/useCountdown';
import { ApiError } from '@/lib/http';
import { es } from '@/lib/i18n/es';
import { useAuthApi } from '../hooks/useAuthApi';
import { useAuthNavigation } from '../hooks/useAuthNavigation';
import { authErrorMessage } from '../messages';
import { ME_QUERY_KEY } from '../session/me';

const MIN_PASSWORD_LENGTH = 12;
const identitySchema = z.object({ name: z.string().trim().min(1), email: z.email() });

type Feedback = { kind: 'text'; text: string } | { kind: 'rate' } | null;

const t = es.auth.signUp;

/** Alta de cuenta: registra, inicia sesión y deja que `/sin-acceso` ofrezca cómo seguir. */
export function SignUpPage() {
  const api = useAuthApi();
  const queryClient = useQueryClient();
  const { go } = useAuthNavigation();
  const countdown = useCountdown();
  const ids = { name: useId(), email: useId(), password: useId() };

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const submitting = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (feedback !== null) alertRef.current?.focus();
  }, [feedback]);

  const waiting = countdown.remaining > 0;
  const message =
    feedback?.kind === 'rate'
      ? waiting
        ? es.auth.errors.rateLimited(countdown.remaining)
        : null
      : (feedback?.text ?? null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || waiting) return;

    const parsed = identitySchema.safeParse({ name, email: email.trim() });
    if (!parsed.success) {
      setFeedback({ kind: 'text', text: t.validation });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFeedback({ kind: 'text', text: t.passwordShort });
      return;
    }

    submitting.current = true;
    setPending(true);
    setFeedback(null);
    try {
      await api.signUpEmail({ ...parsed.data, password });
      await api.signInEmail({ email: parsed.data.email, password });
      queryClient.removeQueries({ queryKey: ME_QUERY_KEY });
      go('/sin-acceso', { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 429 && error.retryAfterSeconds) {
        countdown.start(error.retryAfterSeconds);
        setFeedback({ kind: 'rate' });
      } else {
        setFeedback({ kind: 'text', text: authErrorMessage(error) });
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <AuthCard title={t.title} description={t.intro}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate>
        <FieldGroup>
          {message ? (
            <Alert variant="destructive" role="alert" ref={alertRef} tabIndex={-1}>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : null}
          <Field>
            <FieldLabel htmlFor={ids.name}>{t.name}</FieldLabel>
            <Input
              id={ids.name}
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={ids.email}>{t.email}</FieldLabel>
            <Input
              id={ids.email}
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={ids.password}>{t.password}</FieldLabel>
            <Input
              id={ids.password}
              type="password"
              autoComplete="new-password"
              aria-describedby={`${ids.password}-hint`}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <p id={`${ids.password}-hint`} className="text-text-muted text-sm">
              {t.passwordHint}
            </p>
          </Field>
          <Button type="submit" disabled={pending || waiting}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? t.pending : t.submit}
          </Button>
          <Link to="/iniciar-sesion" className="text-sm underline underline-offset-4">
            {t.haveAccount}
          </Link>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}
