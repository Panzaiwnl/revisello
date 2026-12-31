import {
  hasMinimumRole,
  MemberRole,
  SocialAccountStatus,
  SocialProvider,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Link2, RefreshCw, Unlink } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  PLATFORM_LABELS,
  SOCIAL_ACCOUNT_STATUS_CLASSES,
  SOCIAL_ACCOUNT_STATUS_LABELS,
} from '@/features/contents/content-labels';
import { cn } from '@/lib/utils';
import {
  disconnectSocialAccount,
  listSocialAccounts,
  listSocialProviders,
  startSocialOAuth,
} from './social-integrations-api';

interface ClientSocialAccountsTabProps {
  clientId: string;
  callbackBanner?: { status: 'connected' | 'error'; provider?: string; message?: string } | null;
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  INSTAGRAM_BUSINESS: 'Instagram Business',
  INSTAGRAM_CREATOR: 'Instagram Creator',
  FACEBOOK_PAGE: 'Página do Facebook',
  LINKEDIN_PERSON: 'Perfil LinkedIn',
  LINKEDIN_ORGANIZATION: 'Página Empresarial LinkedIn',
};

export function ClientSocialAccountsTab({
  clientId,
  callbackBanner,
}: ClientSocialAccountsTabProps) {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [connectingProvider, setConnectingProvider] = useState<SocialProvider | null>(null);

  const orgId = activeOrganization?.id;
  const canManage = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const providersQuery = useQuery({
    queryKey: ['org', orgId, 'social-providers'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () => listSocialProviders({ accessToken: accessToken!, organizationId: orgId! }),
  });

  const accountsQuery = useQuery({
    queryKey: ['org', orgId, 'social-accounts', clientId],
    enabled: Boolean(accessToken && orgId && clientId),
    queryFn: () =>
      listSocialAccounts({ clientId }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const connectMutation = useMutation({
    mutationFn: (provider: SocialProvider) =>
      startSocialOAuth(
        { clientId, provider, redirectPath: `/app/clients/${clientId}` },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onMutate: (provider) => {
      setErrorMsg(null);
      setConnectingProvider(provider);
    },
    onSuccess: (data) => {
      window.location.href = data.authorizationUrl;
    },
    onError: (err) => {
      setConnectingProvider(null);
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível iniciar o OAuth.');
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (accountId: string) =>
      disconnectSocialAccount(accountId, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({
        queryKey: ['org', orgId, 'social-accounts', clientId],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao desconectar conta social.');
    },
  });

  const accounts = accountsQuery.data?.data ?? [];
  const activeProviders = providersQuery.data?.active ?? [];
  const upcomingProviders = providersQuery.data?.upcoming ?? [];

  return (
    <div className="space-y-8">
      {callbackBanner && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-2.5 rounded-md border px-4 py-3 text-sm',
            callbackBanner.status === 'connected'
              ? 'border-success/35 bg-success/10 text-success'
              : 'border-destructive/35 bg-destructive/10 text-destructive',
          )}
        >
          {callbackBanner.status === 'connected' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>
            {callbackBanner.status === 'connected'
              ? `Conta(s) ${callbackBanner.provider ?? ''} conectada(s) com sucesso!`
              : callbackBanner.message || 'Não foi possível concluir a conexão OAuth.'}
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-md border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {errorMsg}
        </div>
      )}

      <section className="space-y-4">
        <div className="border-b border-border pb-2.5">
          <p className="editorial-eyebrow">Integrações oficiais</p>
          <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
            Conectar redes sociais
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Autorize via OAuth 2.0 oficial. O Revisello nunca solicita a senha das contas do
            cliente.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {activeProviders.map((item) => (
            <div
              key={item.provider}
              className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-foreground">
                    {PLATFORM_LABELS[item.provider]}
                  </span>
                  <Badge variant={item.configured ? 'success' : 'secondary'}>
                    {item.configured ? 'Disponível' : 'Configurar'}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {item.provider === SocialProvider.INSTAGRAM &&
                    'Contas profissionais (Business/Creator): imagem, carrossel, Reels e Stories.'}
                  {item.provider === SocialProvider.FACEBOOK &&
                    'Páginas administradas: texto, imagem, múltiplas fotos e vídeos.'}
                  {item.provider === SocialProvider.LINKEDIN &&
                    'Perfis pessoais e Páginas Empresariais: texto, imagens, vídeos e documentos.'}
                </p>
              </div>
              {canManage && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={connectingProvider === item.provider || !item.configured}
                  onClick={() => connectMutation.mutate(item.provider)}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {connectingProvider === item.provider
                    ? 'Redirecionando...'
                    : `Conectar ${PLATFORM_LABELS[item.provider]}`}
                </Button>
              )}
            </div>
          ))}
        </div>

        {upcomingProviders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
            <span>Em breve:</span>
            {upcomingProviders.map((item) => (
              <Badge key={item.provider} variant="outline" className="opacity-75">
                {PLATFORM_LABELS[item.provider]}
              </Badge>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="border-b border-border pb-2.5">
          <p className="editorial-eyebrow">Vínculos ativos</p>
          <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
            Contas conectadas ({accounts.length})
          </h2>
        </div>

        {accountsQuery.isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : accounts.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            Nenhuma rede social conectada para este cliente ainda.
          </p>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border bg-card">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      className="h-10 w-10 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary font-display text-xs font-bold text-secondary-foreground">
                      {acc.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{acc.displayName}</span>
                      {acc.username && (
                        <span className="text-xs text-muted-foreground">@{acc.username}</span>
                      )}
                      <Badge className={SOCIAL_ACCOUNT_STATUS_CLASSES[acc.status]}>
                        {SOCIAL_ACCOUNT_STATUS_LABELS[acc.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.provider}
                      {acc.tokenExpiresAt
                        ? ` · Token válido até ${new Date(acc.tokenExpiresAt).toLocaleDateString('pt-BR')}`
                        : ''}
                    </p>
                    {acc.lastError && (
                      <p className="mt-1 text-xs text-destructive">{acc.lastError}</p>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2">
                    {acc.status !== SocialAccountStatus.CONNECTED && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => connectMutation.mutate(acc.provider)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reconectar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={disconnectMutation.isPending}
                      onClick={() => disconnectMutation.mutate(acc.id)}
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Desconectar
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
