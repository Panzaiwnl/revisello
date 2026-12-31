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
    apiRequest<{ organization: { id: string } }>(`/invitations/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      accessToken,
    })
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
    <AuthLayout title="Convite para Organização" subtitle="Valide seu acesso à equipe no Revisello.">
      {!accessToken && !isLoading ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            Entre ou crie uma conta com o e-mail convidado para aceitar este convite.
          </p>
          <div className="flex justify-center gap-3">
            <Link to="/login">
              <Button>Entrar</Button>
            </Link>
            <Link to="/register">
              <Button variant="outline">Criar conta</Button>
            </Link>
          </div>
        </div>
      ) : status === 'error' ? (
        <div className="space-y-4 text-center">
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            {errorMessage}
          </div>
          <Link to="/app/dashboard" className="text-sm font-medium text-primary hover:underline">
            Ir para o painel
          </Link>
        </div>
      ) : (
        <p className="text-center text-sm text-muted-foreground">Aceitando convite...</p>
      )}
    </AuthLayout>
  );
}
