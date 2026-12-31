import {
  ApprovalStatus,
  ClientStatus,
  ContentType,
  hasMinimumRole,
  MemberRole,
  SocialPlatform,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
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
import { Skeleton } from '@/components/ui/skeleton';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
} from '@/features/contents/content-labels';
import { ClientSocialAccountsTab } from '@/features/social-integrations/client-social-accounts-tab';
import { cn } from '@/lib/utils';
import { ClientFormModal } from './client-form-modal';
import {
  archiveClient,
  getClientById,
  restoreClient,
  updateClient,
  type SaveClientPayload,
} from './clients-api';

type DetailTab = 'overview' | 'social' | 'plans' | 'contents';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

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
  const callbackBanner: {
    status: 'connected' | 'error';
    provider?: string;
    message?: string;
  } | null =
    socialStatusParam === 'connected' || socialStatusParam === 'error'
      ? {
          status: socialStatusParam,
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
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (clientQuery.isError || !clientQuery.data) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4">
        <Link
          to="/app/clients"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para clientes
        </Link>
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 p-4 text-sm text-destructive"
        >
          Cliente não encontrado ou sem permissão de acesso.
        </div>
      </div>
    );
  }

  const client = clientQuery.data;
  const primaryColor = client.brandIdentity?.primaryColor || '#B94C37';
  const secondaryColor = client.brandIdentity?.secondaryColor || '#71836A';

  return (
    <div className="mx-auto max-w-[1200px] space-y-8">
      <Link
        to="/app/clients"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Voltar para clientes
      </Link>

      {/* Cabeçalho Dossiê da Marca */}
      <header className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex h-1.5 w-full">
          <div className="flex-1" style={{ backgroundColor: primaryColor }} />
          <div className="w-1/4" style={{ backgroundColor: secondaryColor }} />
        </div>

        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {client.logoUrl ? (
              <img
                src={client.logoUrl}
                alt={client.name}
                className="h-16 w-16 rounded-md border border-border object-cover"
              />
            ) : (
              <div
                className="flex h-16 w-16 items-center justify-center rounded-md font-display text-xl font-bold text-[#FAF8F4]"
                style={{ backgroundColor: primaryColor }}
              >
                {getInitials(client.name)}
              </div>
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
                  {client.name}
                </h1>
                <Badge variant={client.status === ClientStatus.ACTIVE ? 'success' : 'secondary'}>
                  {client.status === ClientStatus.ACTIVE ? 'Ativo' : 'Arquivado'}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {[client.companyName, client.segment].filter(Boolean).join(' · ') ||
                  'Sem empresa ou segmento informado'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" />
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
                  <Archive className="h-3.5 w-3.5" />
                  Arquivar
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={restoreMutation.isPending}
                  onClick={() => restoreMutation.mutate()}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar
                </Button>
              ))}
          </div>
        </div>

        {/* Faixa de indicadores integrada ao dossiê */}
        <div className="grid grid-cols-2 divide-y divide-border border-t border-border bg-surface-subtle sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-4">
            <p className="editorial-eyebrow">Planejamentos</p>
            <p className="mt-1 font-display text-2xl font-semibold text-foreground tabular-figures">
              {client.stats.contentPlans}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="editorial-eyebrow">Conteúdos</p>
            <p className="mt-1 font-display text-2xl font-semibold text-foreground tabular-figures">
              {client.stats.contents}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="editorial-eyebrow">Aguardando aprovação</p>
            <p
              className={cn(
                'mt-1 font-display text-2xl font-semibold tabular-figures',
                client.stats.pendingApprovals > 0 ? 'text-primary' : 'text-foreground',
              )}
            >
              {client.stats.pendingApprovals}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="editorial-eyebrow">Arquivos</p>
            <p className="mt-1 font-display text-2xl font-semibold text-foreground tabular-figures">
              {client.stats.mediaAssets}
            </p>
          </div>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {/* Abas editoriais */}
      <div className="flex flex-wrap gap-1 border-b border-border">
        {(
          [
            { id: 'overview', label: 'Visão geral & Marca' },
            { id: 'social', label: 'Redes sociais' },
            { id: 'plans', label: `Planejamentos (${client.stats.contentPlans})` },
            { id: 'contents', label: `Conteúdos (${client.stats.contents})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'border-b-2 px-4 py-2.5 text-sm font-medium transition-colors duration-150',
              activeTab === tab.id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'social' && clientId && (
        <ClientSocialAccountsTab clientId={clientId} callbackBanner={callbackBanner} />
      )}

      {activeTab === 'overview' && (
        <div className="grid gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <div className="border-b border-border pb-2.5">
              <p className="editorial-eyebrow">Relacionamento</p>
              <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
                Contato e canais
              </h2>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="text-foreground">{client.email || 'E-mail não informado'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Phone className="h-4 w-4 shrink-0" />
                <span className="text-foreground">{client.phone || 'Telefone não informado'}</span>
              </div>
              <div className="flex items-center gap-2.5 text-muted-foreground">
                <Globe className="h-4 w-4 shrink-0" />
                <span className="text-foreground">
                  {client.socialLinks?.website || 'Website não informado'}
                </span>
              </div>

              {(client.socialLinks?.instagram ||
                client.socialLinks?.tiktok ||
                client.socialLinks?.linkedin) && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {client.socialLinks?.instagram && (
                    <Badge variant="outline">Instagram · {client.socialLinks.instagram}</Badge>
                  )}
                  {client.socialLinks?.tiktok && (
                    <Badge variant="outline">TikTok · {client.socialLinks.tiktok}</Badge>
                  )}
                  {client.socialLinks?.linkedin && (
                    <Badge variant="outline">LinkedIn · {client.socialLinks.linkedin}</Badge>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="space-y-4 lg:border-l lg:border-border lg:pl-8">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div>
                <p className="editorial-eyebrow">Direção de arte</p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
                  Identidade visual e diretrizes
                </h2>
              </div>
              <Palette className="h-4 w-4 text-primary" />
            </div>

            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2">
                  <span
                    className="h-5 w-5 rounded-sm border border-border"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <span className="font-mono text-xs text-foreground">{primaryColor}</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-md border border-border bg-card px-3 py-2">
                  <span
                    className="h-5 w-5 rounded-sm border border-border"
                    style={{ backgroundColor: secondaryColor }}
                  />
                  <span className="font-mono text-xs text-foreground">{secondaryColor}</span>
                </div>
              </div>

              {client.brandIdentity?.fonts && (
                <div>
                  <p className="editorial-eyebrow">Tipografia</p>
                  <p className="mt-1 text-foreground">{client.brandIdentity.fonts}</p>
                </div>
              )}

              {client.brandIdentity?.guidelines && (
                <div>
                  <p className="editorial-eyebrow">Diretrizes</p>
                  <p className="mt-1 leading-relaxed text-foreground">
                    {client.brandIdentity.guidelines}
                  </p>
                </div>
              )}

              <div>
                <p className="editorial-eyebrow">Observações internas</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed text-muted-foreground">
                  {client.notes || 'Nenhuma observação cadastrada.'}
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'plans' && (
        <section className="space-y-3">
          {client.contentPlans.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              Nenhum planejamento editorial criado para este cliente ainda.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {client.contentPlans.map((plan) => (
                <div key={plan.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                  <span className="font-medium text-foreground">{plan.title}</span>
                  <Badge variant="outline">{plan.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'contents' && (
        <section className="space-y-3">
          {client.contents.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              Nenhum conteúdo criado para este cliente ainda.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {client.contents.map((content) => (
                <Link
                  key={content.id}
                  to={`/app/contents/${content.id}`}
                  className="group flex items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-surface-subtle"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground group-hover:text-primary">
                      {content.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {PLATFORM_LABELS[content.platform as SocialPlatform] ?? content.platform} ·{' '}
                      {CONTENT_TYPE_LABELS[content.type as ContentType] ?? content.type}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Badge
                      className={
                        APPROVAL_STATUS_CLASSES[content.approvalStatus as ApprovalStatus] ?? ''
                      }
                    >
                      {APPROVAL_STATUS_LABELS[content.approvalStatus as ApprovalStatus] ??
                        content.approvalStatus}
                    </Badge>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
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
