import {
  ApprovalStatus,
  hasMinimumRole,
  MemberRole,
  SocialAccountStatus,
  SocialPublicationStatus,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ExternalLink, RefreshCw, Send, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  PLATFORM_LABELS,
  SOCIAL_PUBLICATION_STATUS_CLASSES,
  SOCIAL_PUBLICATION_STATUS_LABELS,
} from '@/features/contents/content-labels';
import { listSocialAccounts } from '@/features/social-integrations/social-integrations-api';
import {
  cancelPublication,
  createPublications,
  listPublications,
  retryPublication,
} from './publishing-api';

interface ContentPublishingPanelProps {
  contentId: string;
  clientId: string;
  currentVersionId: string | null;
  currentVersionNumber: number;
  approvalStatus: ApprovalStatus;
}

export function ContentPublishingPanel({
  contentId,
  clientId,
  currentVersionId,
  currentVersionNumber,
  approvalStatus,
}: ContentPublishingPanelProps) {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'NOW' | 'SCHEDULED'>('NOW');
  const [scheduledLocal, setScheduledLocal] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  const orgId = activeOrganization?.id;
  const canPublish = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;
  const isApproved = approvalStatus === ApprovalStatus.APPROVED && Boolean(currentVersionId);

  const accountsQuery = useQuery({
    queryKey: ['org', orgId, 'social-accounts', clientId],
    enabled: Boolean(accessToken && orgId && clientId),
    queryFn: () =>
      listSocialAccounts({ clientId }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const publicationsQuery = useQuery({
    queryKey: ['org', orgId, 'publications', contentId],
    enabled: Boolean(accessToken && orgId && contentId),
    queryFn: () =>
      listPublications({ contentId }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const refreshData = () => {
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'publications', contentId] });
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents', contentId] });
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents'] });
  };

  const publishMutation = useMutation({
    mutationFn: () => {
      const scheduledAt =
        mode === 'SCHEDULED' && scheduledLocal ? new Date(scheduledLocal).toISOString() : undefined;
      return createPublications(
        {
          contentId,
          contentVersionId: currentVersionId!,
          socialAccountIds: selectedAccountIds,
          scheduledAt,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
        },
        { accessToken: accessToken!, organizationId: orgId! },
      );
    },
    onSuccess: () => {
      setFeedback({
        type: 'success',
        text:
          mode === 'SCHEDULED'
            ? 'Publicação agendada com sucesso!'
            : 'Publicação enviada para as redes selecionadas!',
      });
      setSelectedAccountIds([]);
      refreshData();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao processar publicação.',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (publicationId: string) =>
      cancelPublication(publicationId, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Agendamento cancelado.' });
      refreshData();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao cancelar publicação.',
      });
    },
  });

  const retryMutation = useMutation({
    mutationFn: (publicationId: string) =>
      retryPublication(publicationId, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Nova tentativa de publicação disparada.' });
      refreshData();
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao reenviar publicação.',
      });
    },
  });

  const connectedAccounts = (accountsQuery.data?.data ?? []).filter(
    (a) => a.status === SocialAccountStatus.CONNECTED,
  );
  const publications = publicationsQuery.data?.data ?? [];

  const toggleAccount = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Publicação em Redes Sociais</CardTitle>
        <CardDescription>
          Publique ou agende a versão aprovada (v{currentVersionNumber}) diretamente nas contas
          conectadas do cliente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {feedback && (
          <div
            role="status"
            className={`rounded-md border px-3 py-2 text-xs ${
              feedback.type === 'error'
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!isApproved ? (
          <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
            Somente conteúdos com status <strong>Aprovado</strong> podem ser publicados ou agendados
            nas redes sociais.
          </p>
        ) : connectedAccounts.length === 0 ? (
          <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
            <p>Nenhuma conta social conectada para este cliente.</p>
            <Link
              to={`/app/clients/${clientId}?tab=social`}
              className="inline-block font-medium text-primary underline"
            >
              Conectar redes sociais do cliente
            </Link>
          </div>
        ) : canPublish ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Contas de destino</Label>
              <div className="space-y-1.5">
                {connectedAccounts.map((acc) => {
                  const checked = selectedAccountIds.includes(acc.id);
                  return (
                    <label
                      key={acc.id}
                      className={`flex cursor-pointer items-center justify-between rounded-md border px-3 py-2 text-xs transition-colors ${
                        checked ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAccount(acc.id)}
                        />
                        <span className="font-medium">{acc.displayName}</span>
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {PLATFORM_LABELS[acc.provider]}
                      </Badge>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={mode === 'NOW' ? 'default' : 'outline'}
                onClick={() => setMode('NOW')}
              >
                <Send className="h-3.5 w-3.5" />
                Publicar agora
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === 'SCHEDULED' ? 'default' : 'outline'}
                onClick={() => setMode('SCHEDULED')}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Agendar
              </Button>
            </div>

            {mode === 'SCHEDULED' && (
              <div className="space-y-1">
                <Label htmlFor="pub-schedule-at" className="text-xs">
                  Data e hora da publicação
                </Label>
                <Input
                  id="pub-schedule-at"
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                />
              </div>
            )}

            <Button
              size="sm"
              className="w-full"
              disabled={
                selectedAccountIds.length === 0 ||
                (mode === 'SCHEDULED' && !scheduledLocal) ||
                publishMutation.isPending
              }
              onClick={() => publishMutation.mutate()}
            >
              {publishMutation.isPending
                ? 'Processando...'
                : mode === 'SCHEDULED'
                  ? `Agendar em ${selectedAccountIds.length} conta(s)`
                  : `Publicar agora em ${selectedAccountIds.length} conta(s)`}
            </Button>
          </div>
        ) : null}

        {publications.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-semibold">Histórico de Publicações ({publications.length})</p>
            {publications.map((pub) => (
              <div key={pub.id} className="space-y-1.5 rounded-md border p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {pub.socialAccount.displayName} ({PLATFORM_LABELS[pub.provider]})
                  </span>
                  <Badge className={SOCIAL_PUBLICATION_STATUS_CLASSES[pub.status]}>
                    {SOCIAL_PUBLICATION_STATUS_LABELS[pub.status]}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {pub.contentVersion ? `v${pub.contentVersion.versionNumber} • ` : ''}
                  {pub.publishedAt
                    ? `Publicado em ${new Date(pub.publishedAt).toLocaleString('pt-BR')}`
                    : pub.scheduledAt
                      ? `Agendado para ${new Date(pub.scheduledAt).toLocaleString('pt-BR')}`
                      : `Criado em ${new Date(pub.createdAt).toLocaleString('pt-BR')}`}
                </p>
                {pub.lastErrorMessage && (
                  <p className="text-[11px] text-destructive">{pub.lastErrorMessage}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {pub.externalPostUrl && (
                    <a
                      href={pub.externalPostUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Ver publicação
                    </a>
                  )}
                  {canPublish &&
                    (pub.status === SocialPublicationStatus.SCHEDULED ||
                      pub.status === SocialPublicationStatus.PENDING) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px]"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(pub.id)}
                      >
                        <XCircle className="h-3 w-3" />
                        Cancelar
                      </Button>
                    )}
                  {canPublish && pub.status === SocialPublicationStatus.FAILED && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      disabled={retryMutation.isPending}
                      onClick={() => retryMutation.mutate(pub.id)}
                    >
                      <RefreshCw className="h-3 w-3" />
                      Tentar novamente
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
