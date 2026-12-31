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

export function RegisterPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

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

            <Button type="submit" size="lg" className="mt-1 w-full" disabled={isSubmitting}>
              <span>{isSubmitting ? 'Criando conta...' : 'Criar conta'}</span>
              {!isSubmitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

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
