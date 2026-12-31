import {
  ApprovalRequestStatus,
  ApprovalStatus,
  getNextApprovalStatuses,
  hasMinimumRole,
  MediaAssetKind,
  MemberRole,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Film,
  History,
  Image as ImageIcon,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
} from '@/features/contents/content-labels';
import { getContentById, transitionContentStatus } from '@/features/contents/contents-api';
import { cn } from '@/lib/utils';
import { listApprovals } from './approvals-api';
import { ContentApprovalPanel } from './content-approval-panel';

type ReviewSideTab = 'comments' | 'history';

export function ApprovalsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<ApprovalRequestStatus | ''>(ApprovalRequestStatus.PENDING);
  const [clientId, setClientId] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [sideTab, setSideTab] = useState<ReviewSideTab>('comments');
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const orgId = activeOrganization?.id;
  const canDecide = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.CREATOR)
    : false;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'approvals-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients(
        { status: 'ACTIVE', limit: 100 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const approvalsQuery = useQuery({
    queryKey: ['org', orgId, 'approvals', { status, clientId, overdueOnly }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listApprovals(
        {
          status: status || undefined,
          clientId: clientId || undefined,
          overdueOnly,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const items = approvalsQuery.data ?? [];
  const selectedItem = items.find((i) => i.id === selectedId) ?? items[0] ?? null;

  useEffect(() => {
    setActiveSlideIndex(0);
    setActionFeedback(null);
  }, [selectedItem?.id]);

  const contentDetailQuery = useQuery({
    queryKey: ['org', orgId, 'contents', selectedItem?.content.id],
    enabled: Boolean(accessToken && orgId && selectedItem?.content.id),
    queryFn: () =>
      getContentById(selectedItem!.content.id, {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'approvals'] });
    if (selectedItem?.content.id) {
      void queryClient.invalidateQueries({
        queryKey: ['org', orgId, 'contents', selectedItem.content.id],
      });
    }
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents'] });
  };

  const transitionMutation = useMutation({
    mutationFn: (nextStatus: ApprovalStatus) =>
      transitionContentStatus(selectedItem!.content.id, nextStatus, {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
    onSuccess: (_, nextStatus) => {
      setActionFeedback({
        type: 'success',
        text:
          nextStatus === ApprovalStatus.APPROVED
            ? 'Conteúdo aprovado com sucesso.'
            : nextStatus === ApprovalStatus.CHANGES_REQUESTED
              ? 'Alterações solicitadas registradas.'
              : 'Status de aprovação atualizado.',
      });
      invalidateAll();
    },
    onError: (err) => {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível atualizar o status.',
      });
    },
  });

  const detail = contentDetailQuery.data;
  const mediaAssets = detail?.currentVersion?.mediaAssets ?? [];
  const activeAsset = mediaAssets[activeSlideIndex] ?? mediaAssets[0] ?? null;
  const nextStatuses = detail ? getNextApprovalStatuses(detail.approvalStatus) : [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Cabeçalho compacto + filtros */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <p className="editorial-eyebrow text-primary">Mesa de revisão</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Central de Aprovações
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5">
            {(
              [
                { value: ApprovalRequestStatus.PENDING, label: 'Pendentes' },
                { value: ApprovalRequestStatus.CHANGES_REQUESTED, label: 'Alterações' },
                { value: ApprovalRequestStatus.APPROVED, label: 'Aprovados' },
                { value: '', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value || 'ALL'}
                type="button"
                onClick={() => setStatus(tab.value)}
                className={cn(
                  'rounded-sm px-3 py-1 text-xs font-medium transition-colors duration-150',
                  status === tab.value
                    ? 'bg-card text-foreground shadow-editorial-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filtrar por cliente"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground"
          >
            <option value="">Todos os clientes</option>
            {clientsQuery.data?.data.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(event) => setOverdueOnly(event.target.checked)}
              className="rounded border-input accent-primary"
            />
            Somente atrasadas
          </label>
        </div>
      </header>

      {approvalsQuery.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-[540px] w-full rounded-lg" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-subtle/60 px-6 py-20 text-center">
          <CheckCircle2 className="h-9 w-9 text-muted-foreground/60" />
          <h2 className="mt-3 font-display text-lg font-semibold text-foreground">
            Nenhuma solicitação nesta fila
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Envie peças criativas para revisão a partir do Planejamento ou da página de conteúdo.
          </p>
          <Link to="/app/calendar" className="mt-5">
            <Button variant="outline" size="sm">
              Ir para o planejamento
            </Button>
          </Link>
        </div>
      ) : (
        /* Ambiente Profissional de Revisão: Fila + Palco Visual + Painel Lateral */
        <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)_340px] lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Coluna 1: Fila de Aprovações */}
          <aside
            aria-label="Fila de aprovações"
            className="space-y-2 lg:max-h-[calc(100vh-190px)] lg:overflow-y-auto lg:pr-1"
          >
            <p className="editorial-eyebrow px-1 pb-1">
              Fila ({items.length})
            </p>
            {items.map((item) => {
              const isOverdue =
                item.status === ApprovalRequestStatus.PENDING &&
                ((item.dueAt && new Date(item.dueAt) < new Date()) ||
                  (item.content.scheduledAt && new Date(item.content.scheduledAt) < new Date()));
              const active = selectedItem?.id === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={cn(
                    'block w-full rounded-lg border p-3.5 text-left transition-colors duration-150',
                    active
                      ? 'border-primary bg-card shadow-editorial-xs'
                      : 'border-border bg-surface-subtle/60 hover:border-foreground/25 hover:bg-card',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 font-display text-sm font-semibold leading-snug text-foreground">
                      {item.content.title}
                    </span>
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      v{item.contentVersion.versionNumber}
                    </Badge>
                  </div>

                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {item.content.client.name} · {PLATFORM_LABELS[item.content.platform]}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                    <Badge className={APPROVAL_STATUS_CLASSES[item.content.approvalStatus]}>
                      {APPROVAL_STATUS_LABELS[item.content.approvalStatus]}
                    </Badge>
                    {isOverdue ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive">
                        <AlertTriangle className="h-3 w-3" />
                        Atrasada
                      </span>
                    ) : item.dueAt ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-figures">
                        <Clock className="h-3 w-3" />
                        {new Date(item.dueAt).toLocaleDateString('pt-BR')}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Coluna 2: Palco Visual Amplo + Legenda + Ações de Decisão */}
          {selectedItem && (
            <section className="space-y-5">
              {/* Cabeçalho do material selecionado + ações rápidas */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="editorial-eyebrow text-primary">
                      {selectedItem.content.client.name}
                    </span>
                    <span className="text-border">·</span>
                    <span className="text-xs text-muted-foreground">
                      {PLATFORM_LABELS[selectedItem.content.platform]} ·{' '}
                      {CONTENT_TYPE_LABELS[selectedItem.content.type]}
                    </span>
                    <Badge variant="outline">
                      Versão v{detail?.currentVersionNumber ?? selectedItem.contentVersion.versionNumber}
                    </Badge>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-foreground sm:text-2xl">
                    {selectedItem.content.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canDecide && nextStatuses.includes(ApprovalStatus.CHANGES_REQUESTED) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={transitionMutation.isPending}
                      onClick={() => transitionMutation.mutate(ApprovalStatus.CHANGES_REQUESTED)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Solicitar alterações
                    </Button>
                  )}
                  {canDecide && nextStatuses.includes(ApprovalStatus.APPROVED) && (
                    <Button
                      size="sm"
                      className="bg-success text-success-foreground hover:bg-success/90"
                      disabled={transitionMutation.isPending}
                      onClick={() => transitionMutation.mutate(ApprovalStatus.APPROVED)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Aprovar versão
                    </Button>
                  )}
                  <Link to={`/app/contents/${selectedItem.content.id}`}>
                    <Button variant="ghost" size="sm">
                      Abrir peça
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>

              {actionFeedback && (
                <div
                  role="status"
                  className={cn(
                    'rounded-md border px-4 py-2.5 text-xs font-medium',
                    actionFeedback.type === 'error'
                      ? 'border-destructive/35 bg-destructive/10 text-destructive'
                      : 'border-success/35 bg-success/10 text-success',
                  )}
                >
                  {actionFeedback.text}
                </div>
              )}

              {/* Palco Criativo */}
              <div className="overflow-hidden rounded-lg border border-border bg-surface-subtle">
                {contentDetailQuery.isLoading ? (
                  <Skeleton className="h-[420px] w-full" />
                ) : activeAsset ? (
                  <div className="relative flex min-h-[380px] items-center justify-center bg-[#181715]/[0.04] p-4 dark:bg-[#0D0C0B]/50 sm:min-h-[460px]">
                    {activeAsset.kind === MediaAssetKind.IMAGE && activeAsset.signedUrl ? (
                      <img
                        src={activeAsset.signedUrl}
                        alt={activeAsset.fileName}
                        className="max-h-[520px] w-auto max-w-full rounded-sm object-contain shadow-editorial-sm"
                      />
                    ) : activeAsset.kind === MediaAssetKind.VIDEO && activeAsset.signedUrl ? (
                      <video
                        src={activeAsset.signedUrl}
                        controls
                        className="max-h-[520px] w-full rounded-sm"
                      />
                    ) : activeAsset.kind === MediaAssetKind.VIDEO ? (
                      <Film className="h-12 w-12 text-muted-foreground" />
                    ) : (
                      <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
                        <FileText className="h-10 w-10" />
                        <span className="text-xs">{activeAsset.fileName}</span>
                      </div>
                    )}

                    {mediaAssets.length > 1 && (
                      <>
                        <Button
                          variant="outline"
                          size="icon"
                          className="absolute left-3 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
                          disabled={activeSlideIndex === 0}
                          onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
                          aria-label="Slide anterior"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="absolute right-3 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
                          disabled={activeSlideIndex === mediaAssets.length - 1}
                          onClick={() =>
                            setActiveSlideIndex((i) => Math.min(mediaAssets.length - 1, i + 1))
                          }
                          aria-label="Próximo slide"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                        <span className="absolute bottom-3 right-3 rounded-sm bg-foreground/80 px-2 py-0.5 text-[11px] font-medium text-background tabular-figures">
                          {activeSlideIndex + 1} / {mediaAssets.length}
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex h-64 flex-col items-center justify-center gap-2 text-muted-foreground">
                    <ImageIcon className="h-8 w-8 opacity-60" />
                    <span className="text-xs">Nenhuma mídia anexada nesta versão.</span>
                  </div>
                )}

                {mediaAssets.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto border-t border-border bg-card p-3">
                    {mediaAssets.map((asset, idx) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        className={cn(
                          'h-14 w-14 shrink-0 overflow-hidden rounded-sm border transition-all',
                          idx === activeSlideIndex
                            ? 'border-primary ring-2 ring-primary/30'
                            : 'border-border opacity-70 hover:opacity-100',
                        )}
                      >
                        {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                          <img
                            src={asset.signedUrl}
                            alt={`Slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-surface-subtle text-[10px] font-semibold text-muted-foreground">
                            #{idx + 1}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Legenda e Informações do Conteúdo */}
              <div className="space-y-4 rounded-lg border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <span className="editorial-eyebrow">Legenda &amp; informações</span>
                  <span className="text-xs text-muted-foreground tabular-figures">
                    {selectedItem.content.scheduledAt
                      ? `Previsto para ${new Date(selectedItem.content.scheduledAt).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`
                      : 'Sem data agendada'}
                  </span>
                </div>

                {detail?.currentVersion?.caption ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {detail.currentVersion.caption}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Nenhuma legenda cadastrada para esta versão.
                  </p>
                )}

                {detail?.currentVersion?.hashtags && detail.currentVersion.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {detail.currentVersion.hashtags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-sm bg-secondary/50 px-2 py-0.5 text-xs text-secondary-foreground"
                      >
                        {tag.startsWith('#') ? tag : `#${tag}`}
                      </span>
                    ))}
                  </div>
                )}

                {selectedItem.decisions[0]?.feedback && (
                  <div className="rounded-md border border-primary/25 bg-primary/[0.05] px-4 py-3 text-xs">
                    <p className="font-semibold text-foreground">
                      Último parecer ({selectedItem.decisions[0].approverName})
                    </p>
                    <p className="mt-1 text-foreground/85">{selectedItem.decisions[0].feedback}</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Coluna 3: Painel Lateral de Comentários e Histórico de Revisões */}
          {selectedItem && (
            <aside className="space-y-4 lg:col-span-2 xl:col-span-1">
              <div className="flex items-center gap-1 rounded-md border border-border bg-surface-subtle p-0.5">
                <button
                  type="button"
                  onClick={() => setSideTab('comments')}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors',
                    sideTab === 'comments'
                      ? 'bg-card text-foreground shadow-editorial-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comentários &amp; Link
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('history')}
                  className={cn(
                    'flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors',
                    sideTab === 'history'
                      ? 'bg-card text-foreground shadow-editorial-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <History className="h-3.5 w-3.5" />
                  Revisões ({detail?.versions.length ?? 0})
                </button>
              </div>

              {sideTab === 'comments' ? (
                <ContentApprovalPanel
                  contentId={selectedItem.content.id}
                  currentVersionId={detail?.currentVersionId ?? null}
                  onStatusChanged={invalidateAll}
                />
              ) : (
                <div className="space-y-3 rounded-lg border border-border bg-card p-5">
                  <p className="editorial-eyebrow">Histórico de versões</p>
                  {!detail?.versions.length ? (
                    <p className="text-xs text-muted-foreground">Carregando histórico...</p>
                  ) : (
                    <ol className="relative space-y-4 border-l border-border pl-4">
                      {detail.versions.map((ver) => (
                        <li key={ver.id} className="relative space-y-1 text-xs">
                          <span
                            className={cn(
                              'absolute -left-[21px] top-1 h-2 w-2 rounded-full border',
                              ver.id === detail.currentVersionId
                                ? 'border-primary bg-primary'
                                : 'border-border bg-card',
                            )}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-semibold text-foreground">
                              Versão v{ver.versionNumber}
                            </span>
                            {ver.id === detail.currentVersionId && (
                              <Badge variant="default">Atual</Badge>
                            )}
                          </div>
                          <p className="text-muted-foreground">
                            {ver.createdBy.fullName} ·{' '}
                            {new Date(ver.createdAt).toLocaleString('pt-BR')}
                          </p>
                          {ver.changeSummary && (
                            <p className="text-foreground/90">{ver.changeSummary}</p>
                          )}
                          {ver.approvalDecisions.map((dec) => (
                            <div
                              key={dec.id}
                              className="mt-1.5 rounded-sm border border-border bg-surface-subtle p-2"
                            >
                              <span className="font-semibold text-foreground">
                                {dec.approverName}:
                              </span>{' '}
                              <span className="text-muted-foreground">
                                {dec.feedback || dec.decision}
                              </span>
                            </div>
                          ))}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
