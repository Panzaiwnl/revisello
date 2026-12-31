import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';
import { AuthLayout } from './auth-layout';

export function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { accessToken, isLoading, refreshMe } = useAuth();
  const { selectOrganization } = useOrganization();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isLoading || !accessToken || !token || status !== 'idle') {
      return;
    }

    setStatus('submitting');
    apiRequest<{ organization: { id: string } }>(
      `/invitations/${encodeURIComponent(token)}/accept`,
      {
        method: 'POST',
        accessToken,
      },
    )
      .then(async (res) => {
        await refreshMe();
        selectOrganization(res.organization.id);
        navigate('/app/dashboard', { replace: true });
      })
      .catch((error) => {
        setStatus('error');
        setErrorMessage(
          error instanceof Error ? error.message : 'Não foi possível aceitar o convite.',
        );
      });
  }, [accessToken, isLoading, navigate, refreshMe, selectOrganization, status, token]);

  return (
    <AuthLayout
      eyebrow="Convite de equipe"
      title="Convite para Organização"
      subtitle="Valide seu acesso para colaborar neste estúdio no Revisello."
    >
      {!accessToken && !isLoading ? (
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Entre ou crie uma conta com o e-mail convidado para aceitar este convite.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/login" className="flex-1">
              <Button size="lg" className="w-full">
                Entrar
              </Button>
            </Link>
            <Link to="/register" className="flex-1">
              <Button size="lg" variant="outline" className="w-full">
                Criar conta
              </Button>
            </Link>
          </div>
        </div>
      ) : status === 'error' ? (
        <div className="space-y-5">
          <div className="rounded-md border border-destructive/35 bg-destructive/10 p-4 text-sm text-destructive">
            {errorMessage}
          </div>
          <Link
            to="/app/dashboard"
            className="inline-block text-sm font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:text-primary"
          >
            Ir para a visão geral
          </Link>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Validando e aceitando seu convite...</p>
      )}
    </AuthLayout>
  );
}
