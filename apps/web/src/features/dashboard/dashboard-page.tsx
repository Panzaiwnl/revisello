import type {
  ApprovalStatus,
  ContentType,
  PublicationStatus,
  SocialPlatform,
} from '@revisello/shared';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_LABELS,
} from '@/features/contents/content-labels';
import { listContents, type ContentListItem } from '@/features/contents/contents-api';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface DashboardSummaryResponse {
  metrics: {
    activeClients: number;
    inProduction: number;
    awaitingApproval: number;
    approved: number;
    changesRequested: number;
    overdueApprovals: number;
  };
  upcomingDeliveries: Array<{
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    approvalStatus: ApprovalStatus;
    scheduledAt: string | null;
    client: { id: string; name: string };
  }>;
  upcomingPublications: Array<{
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    publicationStatus: PublicationStatus;
    scheduledAt: string | null;
    client: { id: string; name: string };
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorName: string;
    createdAt: string;
  }>;
}

const ACTION_LABELS: Record<string, string> = {
  ORGANIZATION_CREATED: 'criou o estúdio',
  ORGANIZATION_UPDATED: 'atualizou as configurações do estúdio',
  MEMBER_ROLE_UPDATED: 'alterou o papel de um membro',
  MEMBER_REMOVED: 'removeu um membro da equipe',
  INVITATION_CREATED: 'enviou um convite de equipe',
  INVITATION_ACCEPTED: 'aceitou o convite da equipe',
  CLIENT_CREATED: 'cadastrou um novo cliente',
  CLIENT_UPDATED: 'atualizou dados de um cliente',
  CLIENT_ARCHIVED: 'arquivou um cliente',
  CLIENT_RESTORED: 'restaurou um cliente',
  CONTENT_PLAN_CREATED: 'criou um planejamento editorial',
  CONTENT_CREATED: 'criou um novo conteúdo',
  CONTENT_UPDATED: 'editou um conteúdo',
  VERSION_CREATED: 'criou uma nova versão',
  STATUS_CHANGED: 'alterou o status de aprovação',
  MEDIA_UPLOADED: 'enviou uma mídia',
  CONTENT_SENT_FOR_APPROVAL: 'enviou conteúdo para aprovação',
  APPROVAL_GRANTED: 'aprovou um conteúdo',
  CHANGES_REQUESTED: 'solicitou alterações em um conteúdo',
  COMMENT_CREATED: 'comentou em um conteúdo',
  EXTERNAL_COMMENT_CREATED: 'deixou um comentário no portal',
  SHARE_LINK_CREATED: 'gerou um link de aprovação',
  SHARE_LINK_REVOKED: 'revogou um link de aprovação',
};

type WorkstreamTab = 'attention' | 'production' | 'all';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function formatEditorialDate(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Sem data';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  }).format(new Date(iso));
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function DashboardPage() {
  const { accessToken, profile } = useAuth();
  const { activeOrganization } = useOrganization();
  const [clientId, setClientId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [workstreamTab, setWorkstreamTab] = useState<WorkstreamTab>('attention');

  const orgId = activeOrganization?.id;
  const hasFilters = Boolean(clientId || from || to);

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'dashboard-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients(
        { status: 'ACTIVE', limit: 100 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const summaryQuery = useQuery({
    queryKey: ['org', orgId, 'dashboard', { clientId, from, to }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () => {
      const qs = new URLSearchParams();
      if (clientId) qs.set('clientId', clientId);
      if (from) qs.set('from', new Date(`${from}T00:00:00.000Z`).toISOString());
      if (to) qs.set('to', new Date(`${to}T23:59:59.999Z`).toISOString());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiRequest<DashboardSummaryResponse>(`/dashboard/summary${suffix}`, {
        accessToken: accessToken!,
        organizationId: orgId!,
      });
    },
  });

  const contentsQuery = useQuery({
    queryKey: ['org', orgId, 'dashboard-contents', { clientId, from, to }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listContents(
        {
          clientId: clientId || undefined,
          from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
          to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
          limit: 24,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const metrics = summaryQuery.data?.metrics;
  const clients = clientsQuery.data?.data ?? [];
  const allContents = contentsQuery.data?.data ?? [];

  const coverByContentId = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const item of allContents) {
      map.set(item.id, item.coverUrl);
    }
    return map;
  }, [allContents]);

  const workstreamItems = useMemo<ContentListItem[]>(() => {
    if (workstreamTab === 'attention') {
      const filtered = allContents.filter(
        (c) =>
          c.approvalStatus === 'AWAITING_APPROVAL' || c.approvalStatus === 'CHANGES_REQUESTED',
      );
      return filtered.slice(0, 6);
    }
    if (workstreamTab === 'production') {
      const filtered = allContents.filter(
        (c) =>
          c.approvalStatus === 'IN_PRODUCTION' ||
          c.approvalStatus === 'INTERNAL_REVIEW' ||
          c.approvalStatus === 'DRAFT',
      );
      return filtered.slice(0, 6);
    }
    return allContents.slice(0, 6);
  }, [allContents, workstreamTab]);

  const totalTrackedContents =
    (metrics?.inProduction ?? 0) +
    (metrics?.awaitingApproval ?? 0) +
    (metrics?.approved ?? 0) +
    (metrics?.changesRequested ?? 0);

  const showOnboarding =
    !hasFilters &&
    !summaryQuery.isLoading &&
    !clientsQuery.isLoading &&
    ((metrics?.activeClients ?? 0) === 0 || totalTrackedContents === 0);

  const firstName = profile?.fullName?.trim().split(/\s+/)[0];
  const todayLabel = formatEditorialDate(new Date());

  const attentionCount = (metrics?.awaitingApproval ?? 0) + (metrics?.changesRequested ?? 0);

  const onboardingSteps = [
    {
      index: '01',
      title: 'Cadastrar o primeiro cliente',
      description: 'Registre a marca, segmento e identidade visual para centralizar as entregas.',
      done: (metrics?.activeClients ?? 0) > 0,
      ctaLabel: 'Ir para clientes',
      to: '/app/clients',
    },
    {
      index: '02',
      title: 'Criar o primeiro conteúdo',
      description: 'Adicione peça visual, legenda e data prevista no planejamento editorial.',
      done: totalTrackedContents > 0 || allContents.length > 0,
      ctaLabel: 'Criar conteúdo',
      to: '/app/calendar?new=content',
    },
    {
      index: '03',
      title: 'Solicitar aprovação do cliente',
      description: 'Envie para revisão interna ou compartilhe o portal de aprovação com o cliente.',
      done:
        (metrics?.awaitingApproval ?? 0) +
          (metrics?.approved ?? 0) +
          (metrics?.changesRequested ?? 0) >
        0,
      ctaLabel: 'Abrir aprovações',
      to: '/app/approvals',
    },
  ];

  return (
    <div className="mx-auto max-w-[1320px] space-y-10">
      {/* Cabeçalho Editorial + Filtros Compactos */}
      <header className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="editorial-eyebrow capitalize">{todayLabel}</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            {firstName ? `Mesa de trabalho, ${firstName}` : 'Mesa de trabalho do estúdio'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Operação criativa de{' '}
            <span className="font-medium text-foreground">{activeOrganization?.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar dashboard por cliente"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="h-9 min-w-[170px] rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          >
            <option value="">Todos os clientes</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>

          <Input
            type="date"
            aria-label="Data inicial"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="h-9 w-[142px] text-xs"
          />

          <Input
            type="date"
            aria-label="Data final"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="h-9 w-[142px] text-xs"
          />

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setClientId('');
                setFrom('');
                setTo('');
              }}
              className="h-9 px-2.5 text-xs text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Limpar
            </Button>
          )}
        </div>
      </header>

      {/* Feedback de erro */}
      {summaryQuery.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>Não foi possível carregar os indicadores do estúdio.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void summaryQuery.refetch();
              void contentsQuery.refetch();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Onboarding Contextual para Organizações Recém-Criadas */}
      {showOnboarding && (
        <section
          aria-label="Primeiros passos no estúdio"
          className="rounded-lg border border-border bg-card p-6 sm:p-8"
        >
          <div className="flex flex-col gap-2 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <p className="editorial-eyebrow text-primary">Primeiros passos</p>
              <h2 className="font-display text-xl font-semibold text-foreground">
                Configure o fluxo do seu estúdio em três etapas
              </h2>
            </div>
            <span className="text-xs font-medium text-muted-foreground tabular-figures">
              {onboardingSteps.filter((s) => s.done).length} de {onboardingSteps.length} concluídas
            </span>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3 md:divide-x md:divide-border">
            {onboardingSteps.map((step, idx) => (
              <div
                key={step.index}
                className={cn('flex flex-col justify-between gap-4', idx > 0 && 'md:pl-6')}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs font-semibold tracking-wider text-muted-foreground">
                      {step.index}
                    </span>
                    {step.done ? (
                      <Badge variant="success">
                        <Check className="h-3 w-3" />
                        Concluído
                      </Badge>
                    ) : (
                      <Badge variant="outline">Pendente</Badge>
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </div>

                {!step.done && (
                  <Link to={step.to}>
                    <Button variant={idx === 0 ? 'default' : 'outline'} size="sm" className="w-fit">
                      {step.ctaLabel}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Faixa Operacional Assimétrica (Prioridade > Ritmo do Estúdio) */}
      <section aria-label="Resumo operacional" className="grid gap-6 lg:grid-cols-12">
        {/* Bloco Prioritário: Aprovações que exigem atenção */}
        <div className="flex flex-col justify-between rounded-lg border border-border border-l-[3px] border-l-primary bg-card p-6 lg:col-span-7">
          {summaryQuery.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-12 w-24" />
              <Skeleton className="h-4 w-72" />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <p className="editorial-eyebrow text-primary">Atenção prioritária</p>
                  <div className="flex items-baseline gap-3">
                    <span className="font-display text-4xl font-bold tracking-tight text-foreground tabular-figures sm:text-5xl">
                      {metrics?.awaitingApproval ?? 0}
                    </span>
                    <span className="text-sm font-medium text-muted-foreground">
                      {metrics?.awaitingApproval === 1
                        ? 'conteúdo aguardando aprovação'
                        : 'conteúdos aguardando aprovação'}
                    </span>
                  </div>
                </div>

                <Link to="/app/approvals">
                  <Button variant="outline" size="sm">
                    Central de aprovações
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-4 text-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={cn(
                      'h-3.5 w-3.5',
                      (metrics?.overdueApprovals ?? 0) > 0
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                    )}
                  />
                  <span className="text-muted-foreground">Aprovações atrasadas:</span>
                  <span
                    className={cn(
                      'font-semibold tabular-figures',
                      (metrics?.overdueApprovals ?? 0) > 0 ? 'text-destructive' : 'text-foreground',
                    )}
                  >
                    {metrics?.overdueApprovals ?? 0}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <RotateCcw
                    className={cn(
                      'h-3.5 w-3.5',
                      (metrics?.changesRequested ?? 0) > 0
                        ? 'text-primary'
                        : 'text-muted-foreground',
                    )}
                  />
                  <span className="text-muted-foreground">Alterações solicitadas:</span>
                  <span
                    className={cn(
                      'font-semibold tabular-figures',
                      (metrics?.changesRequested ?? 0) > 0 ? 'text-primary' : 'text-foreground',
                    )}
                  >
                    {metrics?.changesRequested ?? 0}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Pulso Secundário do Estúdio (Sem cards repetitivos) */}
        <div className="flex flex-col justify-between border-y border-border py-5 lg:col-span-5 lg:border-y-0 lg:border-l lg:py-1 lg:pl-7">
          <p className="editorial-eyebrow">Ritmo de produção</p>

          {summaryQuery.isLoading ? (
            <div className="my-4 grid grid-cols-3 gap-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : (
            <div className="my-4 grid grid-cols-3 gap-4 divide-x divide-border">
              <div className="space-y-1">
                <p className="font-display text-3xl font-semibold text-foreground tabular-figures">
                  {metrics?.inProduction ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Em produção</p>
              </div>
              <div className="space-y-1 pl-4">
                <p className="font-display text-3xl font-semibold text-success tabular-figures">
                  {metrics?.approved ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Aprovados</p>
              </div>
              <div className="space-y-1 pl-4">
                <p className="font-display text-3xl font-semibold text-foreground tabular-figures">
                  {metrics?.activeClients ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Clientes ativos</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {attentionCount > 0
                ? `${attentionCount} item(ns) aguardando decisão ou ajuste.`
                : 'Nenhuma pendência crítica de aprovação.'}
            </span>
            <Link
              to="/app/calendar"
              className="font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-primary"
            >
              Ver agenda
            </Link>
          </div>
        </div>
      </section>

      {/* Corpo Principal Assimétrico */}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Coluna Esquerda: Galeria de Materiais + Entregas & Publicações */}
        <div className="space-y-10">
          {/* Materiais em andamento com miniaturas reais */}
          <section aria-label="Materiais criativos em andamento" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="editorial-eyebrow">Prancheta ativa</p>
                <h2 className="mt-0.5 font-display text-lg font-semibold text-foreground">
                  Materiais recentes
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-md border border-border bg-surface-subtle p-0.5">
                {(
                  [
                    { id: 'attention', label: 'Atenção' },
                    { id: 'production', label: 'Em produção' },
                    { id: 'all', label: 'Todos' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWorkstreamTab(tab.id)}
                    className={cn(
                      'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors duration-150',
                      workstreamTab === tab.id
                        ? 'bg-card text-foreground shadow-editorial-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {contentsQuery.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="space-y-2.5">
                    <Skeleton className="aspect-[4/3] w-full rounded-md" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : workstreamItems.length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed border-border bg-surface-subtle/60 p-6 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    {workstreamTab === 'attention'
                      ? 'Nenhum material aguardando revisão ou ajuste.'
                      : workstreamTab === 'production'
                        ? 'Nenhum conteúdo em produção no momento.'
                        : 'Nenhum conteúdo encontrado para os filtros aplicados.'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Crie uma nova peça no planejamento editorial para acompanhar aqui.
                  </p>
                </div>
                <Link to="/app/calendar?new=content">
                  <Button variant="outline" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Novo conteúdo
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
                {workstreamItems.map((item) => (
                  <Link
                    key={item.id}
                    to={`/app/contents/${item.id}`}
                    className="group block space-y-2.5 focus-visible:outline-none"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden rounded-md border border-border bg-surface-subtle transition-colors duration-200 group-hover:border-foreground/30">
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 ease-editorial group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-secondary/25 px-4 text-center">
                          <ImageIcon className="h-5 w-5 text-muted-foreground/70" />
                          <span className="text-[11px] font-medium text-muted-foreground">
                            {CONTENT_TYPE_LABELS[item.type]}
                          </span>
                        </div>
                      )}
                      <span className="absolute left-2 top-2 rounded-sm bg-card/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground backdrop-blur-[2px]">
                        {PLATFORM_LABELS[item.platform]}
                      </span>
                      <span className="absolute bottom-2 right-2 rounded-sm bg-foreground/80 px-1.5 py-0.5 text-[10px] font-semibold text-background tabular-figures">
                        v{item.currentVersionNumber}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <p className="truncate font-display text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                        {item.title}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">
                          {item.client.name}
                        </span>
                        <Badge
                          className={cn(
                            'shrink-0 text-[10px]',
                            APPROVAL_STATUS_CLASSES[item.approvalStatus],
                          )}
                        >
                          {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                        </Badge>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Próximas entregas & Próximas publicações (Listas editoriais com divisórias) */}
          <div className="grid gap-8 md:grid-cols-2">
            {/* Próximas entregas */}
            <section aria-label="Próximas entregas" className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  <h2 className="font-display text-base font-semibold text-foreground">
                    Próximas entregas
                  </h2>
                </div>
                <Link
                  to="/app/approvals"
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                >
                  Ver fila
                </Link>
              </div>

              {summaryQuery.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : !summaryQuery.data?.upcomingDeliveries.length ? (
                <p className="py-4 text-xs text-muted-foreground">
                  Nenhuma entrega pendente de aprovação prevista para este período.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {summaryQuery.data.upcomingDeliveries.map((item) => {
                    const thumb = coverByContentId.get(item.id);
                    return (
                      <li key={item.id}>
                        <Link
                          to={`/app/contents/${item.id}`}
                          className="group flex items-center gap-3 py-3 transition-colors hover:bg-surface-subtle/80"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-border bg-surface-subtle">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
                                {getInitials(item.client.name)}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {item.client.name} · {PLATFORM_LABELS[item.platform]} ·{' '}
                              <span className="tabular-figures">
                                {formatShortDate(item.scheduledAt)}
                              </span>
                            </p>
                          </div>

                          <Badge
                            className={cn(
                              'shrink-0 text-[10px]',
                              APPROVAL_STATUS_CLASSES[item.approvalStatus],
                            )}
                          >
                            {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                          </Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Próximas publicações */}
            <section aria-label="Próximas publicações" className="space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  <h2 className="font-display text-base font-semibold text-foreground">
                    Próximas publicações
                  </h2>
                </div>
                <Link
                  to="/app/calendar"
                  className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
                >
                  Calendário
                </Link>
              </div>

              {summaryQuery.isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : !summaryQuery.data?.upcomingPublications.length ? (
                <p className="py-4 text-xs text-muted-foreground">
                  Nenhuma publicação aprovada agendada no momento.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {summaryQuery.data.upcomingPublications.map((item) => {
                    const thumb = coverByContentId.get(item.id);
                    return (
                      <li key={item.id}>
                        <Link
                          to={`/app/contents/${item.id}`}
                          className="group flex items-center gap-3 py-3 transition-colors hover:bg-surface-subtle/80"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-border bg-surface-subtle">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
                                {getInitials(item.client.name)}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                              {item.title}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {item.client.name} · {PLATFORM_LABELS[item.platform]} ·{' '}
                              <span className="tabular-figures">
                                {formatShortDate(item.scheduledAt)}
                              </span>
                            </p>
                          </div>

                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                          </Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* Coluna Direita: Acesso Rápido aos Clientes + Atividades Recentes */}
        <aside className="space-y-10 lg:border-l lg:border-border lg:pl-8">
          {/* Acesso rápido aos clientes */}
          <section aria-label="Acesso rápido aos clientes" className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div>
                <p className="editorial-eyebrow">Portfólio</p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
                  Acesso rápido aos clientes
                </h2>
              </div>
              <Link
                to="/app/clients"
                className="text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                Ver todos
              </Link>
            </div>

            {clientsQuery.isLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : clients.length === 0 ? (
              <div className="space-y-3 py-3">
                <p className="text-xs text-muted-foreground">
                  Nenhum cliente ativo cadastrado ainda.
                </p>
                <Link to="/app/clients">
                  <Button variant="outline" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Cadastrar cliente
                  </Button>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {clients.slice(0, 6).map((client) => (
                  <li key={client.id}>
                    <Link
                      to={`/app/clients/${client.id}`}
                      className="group flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-surface-subtle/70"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {client.logoUrl ? (
                          <img
                            src={client.logoUrl}
                            alt={client.name}
                            loading="lazy"
                            className="h-9 w-9 shrink-0 rounded-sm border border-border object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-border bg-secondary/50 font-display text-xs font-bold text-secondary-foreground">
                            {getInitials(client.name)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">
                            {client.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {client.segment ?? 'Marca ativa'}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {typeof client._count?.contents === 'number' && (
                          <span className="tabular-figures">{client._count.contents} peças</span>
                        )}
                        <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Atividades recentes */}
          <section aria-label="Atividades recentes" className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div>
                <p className="editorial-eyebrow">Registro</p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-foreground">
                  Atividades recentes
                </h2>
              </div>
              <Calendar className="h-4 w-4 text-muted-foreground" />
            </div>

            {summaryQuery.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : !summaryQuery.data?.recentActivities.length ? (
              <p className="py-3 text-xs text-muted-foreground">
                As movimentações da equipe e dos clientes aparecerão aqui.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l border-border pl-4">
                {summaryQuery.data.recentActivities.slice(0, 8).map((log) => (
                  <li key={log.id} className="relative text-xs">
                    <span
                      className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-border bg-card"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed text-foreground">
                      <span className="font-semibold">{log.actorName}</span>{' '}
                      <span className="text-muted-foreground">
                        {ACTION_LABELS[log.action] ?? log.action.toLowerCase().replace(/_/g, ' ')}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-figures">
                      {formatRelativeTime(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
