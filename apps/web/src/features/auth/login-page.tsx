import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from './auth-layout';

const loginSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { signIn, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
      navigate('/app/dashboard', { replace: true });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Não foi possível entrar.');
    }
  };

  return (
    <AuthLayout
      eyebrow="Acesso ao estúdio"
      title="Entrar no Revisello"
      subtitle="Retome o planejamento editorial, os materiais em produção e as aprovações da sua equipe."
    >
      {!isConfigured && (
        <div className="rounded-md border border-border bg-card px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Supabase Auth ainda não configurado neste ambiente. Preencha{' '}
          <code className="font-semibold text-foreground">VITE_SUPABASE_URL</code> e{' '}
          <code className="font-semibold text-foreground">VITE_SUPABASE_ANON_KEY</code> em{' '}
          <code className="font-semibold text-foreground">apps/web/.env</code>.
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Senha</Label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              Esqueceu a senha?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            {...register('password')}
          />
          {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          <span>{isSubmitting ? 'Entrando...' : 'Entrar'}</span>
          {!isSubmitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="border-t border-border pt-6 text-sm text-muted-foreground">
        Ainda não tem conta?{' '}
        <Link to="/register" className="font-semibold text-foreground underline decoration-primary/60 underline-offset-4 transition-colors hover:text-primary">
          Criar conta grátis
        </Link>
      </div>
    </AuthLayout>
  );
}
