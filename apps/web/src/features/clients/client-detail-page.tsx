import { ClientStatus, hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FileText,
  FolderOpen,
  Globe,
  Mail,
  Palette,
  Pencil,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ClientSocialAccountsTab } from '@/features/social-integrations/client-social-accounts-tab';
import { ClientFormModal } from './client-form-modal';
import {
  archiveClient,
  getClientById,
  restoreClient,
  updateClient,
  type SaveClientPayload,
} from './clients-api';

type DetailTab = 'overview' | 'social' | 'plans' | 'contents';

export function ClientDetailPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const [searchParams] = useSearchParams();
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const initialTab = (searchParams.get('tab') as DetailTab | null) ?? 'overview';
  const [activeTab, setActiveTab] = useState<DetailTab>(
    ['overview', 'social', 'plans', 'contents'].includes(initialTab) ? initialTab : 'overview',
  );
  const socialStatusParam = searchParams.get('social_status');
  const callbackBanner: { status: 'connected' | 'error'; provider?: string; message?: string } | null =
    socialStatusParam === 'connected' || socialStatusParam === 'error'
      ? {
          status: socialStatusParam as 'connected' | 'error',
          provider: searchParams.get('social_provider') ?? undefined,
          message: searchParams.get('social_message') ?? undefined,
        }
      : null;
  const [editOpen, setEditOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const orgId = activeOrganization?.id;
  const canEdit = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;
  const canArchive = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.ADMIN)
    : false;

  const clientQuery = useQuery({
    queryKey: ['org', orgId, 'clients', clientId],
    enabled: Boolean(accessToken && orgId && clientId),
    queryFn: () =>
      getClientById(clientId!, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const invalidateClient = () => {
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'clients'] });
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'clients', clientId] });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: SaveClientPayload) =>
      updateClient(clientId!, payload, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setActionError(null);
      setEditOpen(false);
      invalidateClient();
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Erro ao atualizar cliente.');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: () =>
      archiveClient(clientId!, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setActionError(null);
      invalidateClient();
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Erro ao arquivar cliente.');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () =>
      restoreClient(clientId!, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      setActionError(null);
      invalidateClient();
    },
    onError: (error) => {
      setActionError(error instanceof Error ? error.message : 'Erro ao restaurar cliente.');
    },
  });

  if (clientQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando dados do cliente...</p>;
  }

  if (clientQuery.isError || !clientQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/app/clients" className="inline-flex items-center gap-1.5 text-sm text-primary">
          <ArrowLeft className="h-4 w-4" /> Voltar para clientes
        </Link>
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Cliente não encontrado ou sem permissão de acesso.
        </div>
      </div>
    );
  }

  const client = clientQuery.data;
  const primaryColor = client.brandIdentity?.primaryColor || '#4F46E5';
  const secondaryColor = client.brandIdentity?.secondaryColor || '#0EA5E9';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        to="/app/clients"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para clientes
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {client.logoUrl ? (
            <img
              src={client.logoUrl}
              alt={client.name}
              className="h-14 w-14 rounded-xl border object-cover"
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-xl text-lg font-bold text-white"
              style={{ backgroundColor: primaryColor }}
            >
              {client.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
              <Badge variant={client.status === ClientStatus.ACTIVE ? 'default' : 'secondary'}>
                {client.status === ClientStatus.ACTIVE ? 'Ativo' : 'Arquivado'}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {[client.companyName, client.segment].filter(Boolean).join(' • ') ||
                'Sem empresa ou segmento informado'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          )}
          {canArchive &&
            (client.status === ClientStatus.ACTIVE ? (
              <Button
                variant="outline"
                size="sm"
                disabled={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate()}
              >
                <Archive className="h-4 w-4" />
                Arquivar
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate()}
              >
                <RotateCcw className="h-4 w-4" />
                Restaurar
              </Button>
            ))}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Planejamentos</p>
              <p className="text-2xl font-semibold">{client.stats.contentPlans}</p>
            </div>
            <Calendar className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Conteúdos</p>
              <p className="text-2xl font-semibold">{client.stats.contents}</p>
            </div>
            <FileText className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Aguardando aprovação</p>
              <p className="text-2xl font-semibold">{client.stats.pendingApprovals}</p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Arquivos</p>
              <p className="text-2xl font-semibold">{client.stats.mediaAssets}</p>
            </div>
            <FolderOpen className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2 border-b">
        {(
          [
            { id: 'overview', label: 'Visão Geral & Marca' },
            { id: 'social', label: 'Redes Sociais' },
            { id: 'plans', label: `Planejamentos (${client.stats.contentPlans})` },
            { id: 'contents', label: `Conteúdos (${client.stats.contents})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'social' && clientId && (
        <ClientSocialAccountsTab clientId={clientId} callbackBanner={callbackBanner} />
      )}

      {activeTab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contato e Redes Sociais</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-4 w-4" />
                <span>{client.email || 'E-mail não informado'}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4" />
                <span>{client.phone || 'Telefone não informado'}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Globe className="h-4 w-4" />
                <span>{client.socialLinks?.website || 'Website não informado'}</span>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {client.socialLinks?.instagram && (
                  <Badge variant="outline">Instagram: {client.socialLinks.instagram}</Badge>
                )}
                {client.socialLinks?.tiktok && (
                  <Badge variant="outline">TikTok: {client.socialLinks.tiktok}</Badge>
                )}
                {client.socialLinks?.linkedin && (
                  <Badge variant="outline">LinkedIn: {client.socialLinks.linkedin}</Badge>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-4 w-4 text-primary" />
                Identidade Visual e Observações
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded-md border"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <span className="font-mono text-xs">{primaryColor}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded-md border"
                    style={{ backgroundColor: secondaryColor }}
                  />
                  <span className="font-mono text-xs">{secondaryColor}</span>
                </div>
              </div>

              {client.brandIdentity?.fonts && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Tipografia</p>
                  <p>{client.brandIdentity.fonts}</p>
                </div>
              )}

              {client.brandIdentity?.guidelines && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Diretrizes</p>
                  <p>{client.brandIdentity.guidelines}</p>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-muted-foreground">Observações internas</p>
                <p className="whitespace-pre-line text-muted-foreground">
                  {client.notes || 'Nenhuma observação cadastrada.'}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'plans' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Planejamentos Editoriais</CardTitle>
            <CardDescription>Planejamentos cadastrados para este cliente.</CardDescription>
          </CardHeader>
          <CardContent>
            {client.contentPlans.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum planejamento criado para este cliente ainda.
              </p>
            ) : (
              <div className="divide-y">
                {client.contentPlans.map((plan) => (
                  <div key={plan.id} className="flex items-center justify-between py-3 text-sm">
                    <span className="font-medium">{plan.title}</span>
                    <Badge variant="outline">{plan.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'contents' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Conteúdos Recentes</CardTitle>
            <CardDescription>Últimos conteúdos vinculados a este cliente.</CardDescription>
          </CardHeader>
          <CardContent>
            {client.contents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum conteúdo criado para este cliente ainda.
              </p>
            ) : (
              <div className="divide-y">
                {client.contents.map((content) => (
                  <div key={content.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium">{content.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {content.platform} • {content.type}
                      </p>
                    </div>
                    <Badge variant="outline">{content.approvalStatus}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ClientFormModal
        open={editOpen}
        initialClient={client}
        isSaving={updateMutation.isPending}
        errorMessage={actionError}
        onClose={() => {
          setEditOpen(false);
          setActionError(null);
        }}
        onSubmit={(payload) => updateMutation.mutate(payload)}
      />
    </div>
  );
}
