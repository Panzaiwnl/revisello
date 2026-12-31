import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Building2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/api-client';
import { AuthLayout } from './auth-layout';

const orgSchema = z.object({
  name: z.string().min(2, 'Informe o nome da sua agência ou estúdio.'),
});

type OrgFormValues = z.infer<typeof orgSchema>;

export function OnboardingPage() {
  const { accessToken, refreshMe, pendingInvitations } = useAuth();
  const { selectOrganization } = useOrganization();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OrgFormValues>({
    resolver: zodResolver(orgSchema),
  });

  const onSubmit = async (values: OrgFormValues) => {
    if (!accessToken) return;
    setServerError(null);
    try {
      const created = await apiRequest<{ id: string }>('/organizations', {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ name: values.name }),
      });
      await refreshMe();
      selectOrganization(created.id);
      navigate('/app/dashboard', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'Não foi possível criar a organização.',
      );
    }
  };

  return (
    <AuthLayout
      eyebrow="Configuração inicial"
      title="Crie sua organização"
      subtitle="Cada organização reúne seus clientes, equipe, planejamentos e aprovações."
    >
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
          <Label htmlFor="name">Nome da agência ou estúdio</Label>
          <Input
            id="name"
            placeholder="Ex: Ateliê Editorial Comunicação"
            {...register('name')}
          />
          {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          <Building2 className="h-4 w-4" />
          <span>{isSubmitting ? 'Criando...' : 'Criar organização'}</span>
          {!isSubmitting && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      {pendingInvitations.length > 0 && (
        <div className="space-y-3 border-t border-border pt-6">
          <p className="editorial-eyebrow">Convites pendentes para seu e-mail</p>
          <ul className="space-y-2">
            {pendingInvitations.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between rounded-md border border-border bg-card px-3.5 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium text-foreground">{invite.organization.name}</p>
                  <p className="text-xs text-muted-foreground">Papel: {invite.role}</p>
                </div>
                <span className="text-xs text-muted-foreground">Use o link recebido</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AuthLayout>
  );
}
