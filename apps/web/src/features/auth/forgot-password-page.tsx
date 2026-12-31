import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from './auth-layout';

const forgotSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
});

type ForgotFormValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null);
    try {
      await resetPassword(values.email);
      setSent(true);
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível enviar o e-mail de recuperação.',
      );
    }
  };

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Informe seu e-mail para receber as instruções de redefinição."
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <div className="rounded-md border border-primary/30 bg-accent p-4 text-sm text-accent-foreground">
            Se existir uma conta com esse e-mail, enviamos um link para redefinir sua senha.
          </div>
          <Link to="/login" className="inline-block text-sm font-medium text-primary hover:underline">
            Voltar para o login
          </Link>
        </div>
      ) : (
        <>
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="voce@agencia.com.br"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando...' : 'Enviar link de recuperação'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Lembrou a senha?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Voltar para o login
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
