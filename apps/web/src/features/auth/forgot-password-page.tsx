import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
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
      eyebrow="Recuperação de acesso"
      title="Recuperar senha"
      subtitle="Informe seu e-mail cadastrado para receber o link de redefinição."
    >
      {sent ? (
        <div className="space-y-5">
          <div className="space-y-2 rounded-lg border border-success/35 bg-success/10 p-5">
            <div className="flex items-center gap-2 text-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-display text-sm font-semibold">Instruções enviadas</span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/85">
              Se existir uma conta associada a esse e-mail, enviamos um link para redefinir sua
              senha.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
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

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail profissional</Label>
              <Input
                id="email"
                type="email"
                placeholder="voce@estudio.com.br"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando...' : 'Enviar link de recuperação'}
            </Button>
          </form>

          <div className="border-t border-border pt-6 text-sm text-muted-foreground">
            Lembrou a senha?{' '}
            <Link
              to="/login"
              className="font-semibold text-foreground underline decoration-primary/60 underline-offset-4 transition-colors hover:text-primary"
            >
              Voltar para o login
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}
