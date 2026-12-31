import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from './auth-layout';

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Informe seu nome completo.'),
    email: z.string().email('Informe um e-mail válido.'),
    password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'As senhas não conferem.',
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
      />
    </svg>
  );
}

export function RegisterPage() {
  const { signUp, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const result = await signUp(values.fullName, values.email, values.password);
      if (result.needsConfirmation) {
        setNeedsConfirmation(true);
      } else {
        navigate('/onboarding', { replace: true });
      }
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Não foi possível criar sua conta.');
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setGoogleLoading(false);
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível continuar com o Google.',
      );
    }
  };

  return (
    <AuthLayout
      eyebrow="Novo estúdio"
      title="Criar conta no Revisello"
      subtitle="Organize clientes, calendários editoriais e aprovações em um único ambiente."
    >
      {needsConfirmation ? (
        <div className="space-y-5">
          <div className="space-y-2 rounded-lg border border-success/35 bg-success/10 p-5">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-display text-sm font-semibold">Confirme seu e-mail</span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/85">
              Enviamos um link de confirmação para o seu endereço. Assim que confirmar, você poderá
              acessar seu estúdio.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:text-primary"
          >
            Voltar para o login
          </Link>
        </div>
      ) : (
        <>
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {serverError}
            </div>
          )}

          <div className="space-y-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full"
              disabled={googleLoading || isSubmitting}
              onClick={() => void handleGoogleSignIn()}
            >
              <GoogleIcon />
              <span>{googleLoading ? 'Redirecionando...' : 'Continuar com Google'}</span>
            </Button>

            <div className="relative flex items-center">
              <div className="flex-1 border-t border-border" />
              <span className="px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                ou com e-mail
              </span>
              <div className="flex-1 border-t border-border" />
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Nome completo</Label>
                <Input
                  id="fullName"
                  placeholder="Ex: Ana Paula Silva"
                  {...register('fullName')}
                />
                {errors.fullName && (
                  <p className="text-xs text-destructive">{errors.fullName.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">E-mail profissional</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@estudio.com.br"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="password">Senha</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Mín. 8 caracteres"
                    {...register('password')}
                  />
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword">Confirmar senha</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repita a senha"
                    {...register('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
                  )}
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                className="mt-1 w-full"
                disabled={isSubmitting || googleLoading}
              >
                <span>{isSubmitting ? 'Criando conta...' : 'Criar conta'}</span>
                {!isSubmitting && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>
          </div>

          <div className="border-t border-border pt-6 text-sm text-muted-foreground">
            Já possui conta?{' '}
            <Link
              to="/login"
              className="font-semibold text-foreground underline decoration-primary/60 underline-offset-4 transition-colors hover:text-primary"
            >
              Entrar
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
