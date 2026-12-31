import {
  ApprovalStatus,
  getNextApprovalStatuses,
  hasMinimumRole,
  MediaAssetKind,
  MemberRole,
  PublicationStatus,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  GitBranch,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ContentApprovalPanel } from '@/features/approvals/content-approval-panel';
import { ContentPublishingPanel } from '@/features/publishing/content-publishing-panel';
import { cn } from '@/lib/utils';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_LABELS,
} from './content-labels';
import {
  createContentVersion,
  deleteMediaAsset,
  getContentById,
  reorderContentMedia,
  transitionContentStatus,
  updateContent,
  updatePublicationStatus,
  uploadMediaDirect,
} from './contents-api';

type ContentWorkspaceTab = 'details' | 'publishing' | 'versions';

export function ContentDetailPage() {
  const { contentId } = useParams<{ contentId: string }>();
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtagsText, setHashtagsText] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [workspaceTab, setWorkspaceTab] = useState<ContentWorkspaceTab>('details');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );
  const [uploading, setUploading] = useState(false);

  const orgId = activeOrganization?.id;
  const canEdit = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.CREATOR)
    : false;
  const canManagePublication = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const contentQuery = useQuery({
    queryKey: ['org', orgId, 'contents', contentId],
    enabled: Boolean(accessToken && orgId && contentId),
    queryFn: () =>
      getContentById(contentId!, { accessToken: accessToken!, organizationId: orgId! }),
  });

  useEffect(() => {
    const data = contentQuery.data;
    if (!data) return;
    setTitle(data.title);
    setDescription(data.currentVersion?.description ?? '');
    setCaption(data.currentVersion?.caption ?? '');
    setHashtagsText((data.currentVersion?.hashtags ?? []).join(' '));
    setScheduledAt(data.scheduledAt ? data.scheduledAt.slice(0, 16) : '');
    setActiveSlideIndex(0);
  }, [contentQuery.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents'] });
    void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents', contentId] });
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      updateContent(
        contentId!,
        {
          title,
          description,
          caption,
          hashtags: hashtagsText
            .split(/[\s,]+/)
            .map((t) => t.trim())
            .filter(Boolean),
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Alterações salvas com sucesso.' });
      invalidate();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Erro ao salvar conteúdo.',
      });
    },
  });

  const newVersionMutation = useMutation({
    mutationFn: () =>
      createContentVersion(
        contentId!,
        {
          description,
          caption,
          hashtags: hashtagsText
            .split(/[\s,]+/)
            .map((t) => t.trim())
            .filter(Boolean),
          changeSummary: 'Nova versão criada manualmente.',
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Nova versão criada com sucesso.' });
      invalidate();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Erro ao criar nova versão.',
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: ApprovalStatus) =>
      transitionContentStatus(contentId!, nextStatus, {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Status de aprovação atualizado.' });
      invalidate();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Transição de status inválida.',
      });
    },
  });

  const pubStatusMutation = useMutation({
    mutationFn: (publicationStatus: PublicationStatus) =>
      updatePublicationStatus(contentId!, publicationStatus, {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
    onSuccess: () => {
      setFeedback({ type: 'success', text: 'Status de publicação atualizado.' });
      invalidate();
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Erro ao atualizar publicação.',
      });
    },
  });

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    const content = contentQuery.data;
    if (!files || files.length === 0 || !content || !accessToken || !orgId) return;

    setUploading(true);
    setFeedback(null);
    const currentCount = content.currentVersion?.mediaAssets.length ?? 0;

    try {
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        if (!file) continue;
        await uploadMediaDirect(
          {
            file,
            clientId: content.clientId,
            contentId: content.id,
            contentVersionId: content.currentVersion?.id,
            sortOrder: currentCount + idx,
          },
          { accessToken, organizationId: orgId },
        );
      }
      setFeedback({ type: 'success', text: 'Upload de mídia concluído.' });
      invalidate();
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Falha no upload de mídia.',
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleMoveMedia = async (index: number, direction: -1 | 1) => {
    const assets = contentQuery.data?.currentVersion?.mediaAssets;
    if (!assets || !accessToken || !orgId || !contentId) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= assets.length) return;

    const ordered = [...assets];
    const [moved] = ordered.splice(index, 1);
    if (!moved) return;
    ordered.splice(targetIndex, 0, moved);

    await reorderContentMedia(
      contentId,
      ordered.map((a) => a.id),
      { accessToken, organizationId: orgId },
    );
    invalidate();
  };

  const handleDeleteMedia = async (assetId: string) => {
    if (!accessToken || !orgId) return;
    await deleteMediaAsset(assetId, { accessToken, organizationId: orgId });
    invalidate();
  };

  if (contentQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1380px] space-y-6">
        <Skeleton className="h-5 w-40" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-[520px] w-full rounded-lg" />
          <Skeleton className="h-[520px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (contentQuery.isError || !contentQuery.data) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-4">
        <Link
          to="/app/calendar"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar ao planejamento
        </Link>
        <div className="rounded-lg border border-destructive/35 bg-destructive/10 p-4 text-sm text-destructive">
          Conteúdo não encontrado.
        </div>
      </div>
    );
  }

  const content = contentQuery.data;
  const nextStatuses = getNextApprovalStatuses(content.approvalStatus);
  const currentMedia = content.currentVersion?.mediaAssets ?? [];
  const activeAsset = currentMedia[activeSlideIndex] ?? currentMedia[0] ?? null;

  return (
    <div className="mx-auto max-w-[1380px] space-y-6">
      {/* Barra superior compacta de contexto e aprovação */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link
              to="/app/calendar"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Planejamento
            </Link>
            <span>/</span>
            <Link
              to={`/app/clients/${content.client.id}`}
              className="font-medium text-primary hover:underline"
            >
              {content.client.name}
            </Link>
            {content.contentPlan && (
              <>
                <span>·</span>
                <span>{content.contentPlan.title}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {content.title}
            </h1>
            <Badge className={APPROVAL_STATUS_CLASSES[content.approvalStatus]}>
              {APPROVAL_STATUS_LABELS[content.approvalStatus]}
            </Badge>
            <Badge variant="outline">v{content.currentVersionNumber}</Badge>
            <Badge variant="secondary">{PLATFORM_LABELS[content.platform]}</Badge>
            <Badge variant="secondary">{CONTENT_TYPE_LABELS[content.type]}</Badge>
          </div>
        </div>

        {/* Ações rápidas de fluxo de aprovação */}
        {canEdit && nextStatuses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {nextStatuses.map((next) => {
              const isApprove = next === ApprovalStatus.APPROVED;
              const isChanges = next === ApprovalStatus.CHANGES_REQUESTED;
              return (
                <Button
                  key={next}
                  variant={isApprove ? 'default' : 'outline'}
                  size="sm"
                  className={
                    isApprove ? 'bg-success text-success-foreground hover:bg-success/90' : undefined
                  }
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate(next)}
                >
                  {isApprove && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {isChanges && <RotateCcw className="h-3.5 w-3.5" />}
                  {isApprove
                    ? 'Aprovar'
                    : isChanges
                      ? 'Solicitar alterações'
                      : APPROVAL_STATUS_LABELS[next]}
                </Button>
              );
            })}
          </div>
        )}
      </header>

      {feedback && (
        <div
          role="alert"
          className={cn(
            'rounded-md border px-4 py-3 text-sm',
            feedback.type === 'error'
              ? 'border-destructive/35 bg-destructive/10 text-destructive'
              : 'border-success/35 bg-success/10 text-success',
          )}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Coluna Principal: Palco Visual em destaque + abas organizadas */}
        <div className="space-y-6">
          {/* Palco de visualização do material */}
          <section
            aria-label="Visualização do material criativo"
            className="overflow-hidden rounded-lg border border-border bg-card"
          >
            <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-5 py-3">
              <div>
                <span className="editorial-eyebrow">Material criativo</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  Versão v{content.currentVersionNumber} · {currentMedia.length} arquivo(s)
                </span>
              </div>

              {canEdit && !content.currentVersion?.isLocked && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Enviando...' : 'Enviar arquivos'}
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/mp4,video/quicktime,video/webm,application/pdf"
                    className="hidden"
                    disabled={uploading}
                    onChange={(event) => void handleFileUpload(event)}
                  />
                </label>
              )}
            </div>

            {currentMedia.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center gap-2 bg-surface-subtle/40 px-6 text-center text-muted-foreground">
                <ImageIcon className="h-8 w-8 opacity-55" />
                <p className="text-sm font-medium text-foreground">
                  Nenhuma mídia enviada nesta versão
                </p>
                <p className="text-xs">
                  Envie imagens, vídeos ou PDFs para revisão e ordene os slides do carrossel.
                </p>
              </div>
            ) : (
              <>
                <div className="relative flex min-h-[380px] items-center justify-center bg-[#181715]/[0.04] p-6 dark:bg-[#0D0C0B]/50 sm:min-h-[460px]">
                  {activeAsset?.kind === MediaAssetKind.IMAGE && activeAsset.signedUrl ? (
                    <img
                      src={activeAsset.signedUrl}
                      alt={activeAsset.fileName}
                      className="max-h-[540px] w-auto max-w-full rounded-sm object-contain shadow-editorial-sm"
                    />
                  ) : activeAsset?.kind === MediaAssetKind.VIDEO && activeAsset.signedUrl ? (
                    <video
                      src={activeAsset.signedUrl}
                      controls
                      className="max-h-[540px] w-full rounded-sm"
                    />
                  ) : activeAsset?.kind === MediaAssetKind.VIDEO ? (
                    <Film className="h-12 w-12 text-muted-foreground" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <FileText className="h-10 w-10" />
                      <span className="text-xs">{activeAsset?.fileName}</span>
                    </div>
                  )}

                  {currentMedia.length > 1 && (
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
                        disabled={activeSlideIndex === currentMedia.length - 1}
                        onClick={() =>
                          setActiveSlideIndex((i) => Math.min(currentMedia.length - 1, i + 1))
                        }
                        aria-label="Próximo slide"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>

                {/* Miniaturas + ordenação de slides */}
                <div className="flex items-center gap-3 overflow-x-auto border-t border-border bg-card p-3.5">
                  {currentMedia.map((asset, idx) => (
                    <div
                      key={asset.id}
                      className={cn(
                        'flex shrink-0 flex-col overflow-hidden rounded-md border transition-colors',
                        idx === activeSlideIndex ? 'border-primary' : 'border-border',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        className="h-16 w-20 bg-surface-subtle"
                      >
                        {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                          <img
                            src={asset.signedUrl}
                            alt={asset.fileName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] font-semibold text-muted-foreground">
                            #{idx + 1}
                          </div>
                        )}
                      </button>

                      {canEdit && (
                        <div className="flex items-center justify-between border-t border-border bg-surface-subtle px-1 py-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveMedia(idx, -1)}
                            aria-label="Mover para esquerda"
                            className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          >
                            <ChevronLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === currentMedia.length - 1}
                            onClick={() => void handleMoveMedia(idx, 1)}
                            aria-label="Mover para direita"
                            className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                          >
                            <ChevronRight className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMedia(asset.id)}
                            aria-label="Excluir mídia"
                            className="p-0.5 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Abas abaixo do palco criativo para não poluir a revisão */}
          <div className="space-y-5">
            <div className="flex gap-1 border-b border-border">
              {(
                [
                  { id: 'details', label: 'Legenda & Briefing' },
                  { id: 'publishing', label: 'Publicação' },
                  { id: 'versions', label: `Histórico de revisões (${content.versions.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={cn(
                    'border-b-2 px-4 py-2.5 text-sm font-medium transition-colors duration-150',
                    workspaceTab === tab.id
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {workspaceTab === 'details' && (
              <div className="space-y-4 rounded-lg border border-border bg-card p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cd-title">Título</Label>
                    <Input
                      id="cd-title"
                      value={title}
                      disabled={!canEdit}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cd-date">Data prevista de publicação</Label>
                    <Input
                      id="cd-date"
                      type="datetime-local"
                      value={scheduledAt}
                      disabled={!canEdit}
                      onChange={(event) => setScheduledAt(event.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cd-caption">Legenda</Label>
                  <textarea
                    id="cd-caption"
                    rows={5}
                    disabled={!canEdit}
                    value={caption}
                    onChange={(event) => setCaption(event.target.value)}
                    className="w-full rounded-md border border-input bg-card px-3.5 py-2.5 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cd-hashtags">Hashtags (separadas por espaço)</Label>
                    <Input
                      id="cd-hashtags"
                      disabled={!canEdit}
                      value={hashtagsText}
                      onChange={(event) => setHashtagsText(event.target.value)}
                      placeholder="#direcaodearte #revisello"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cd-pub-status">Status de publicação</Label>
                    <select
                      id="cd-pub-status"
                      disabled={!canManagePublication}
                      value={content.publicationStatus}
                      onChange={(event) =>
                        pubStatusMutation.mutate(event.target.value as PublicationStatus)
                      }
                      className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
                    >
                      {Object.values(PublicationStatus).map((pub) => (
                        <option key={pub} value={pub}>
                          {PUBLICATION_STATUS_LABELS[pub]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cd-description">Briefing / Descrição interna</Label>
                  <textarea
                    id="cd-description"
                    rows={2}
                    disabled={!canEdit}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="w-full rounded-md border border-input bg-card px-3.5 py-2 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                  />
                </div>

                {canEdit && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={newVersionMutation.isPending}
                      onClick={() => newVersionMutation.mutate()}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      Nova versão (v{content.currentVersionNumber + 1})
                    </Button>
                    <Button
                      size="sm"
                      disabled={saveMutation.isPending}
                      onClick={() => saveMutation.mutate()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saveMutation.isPending ? 'Salvando...' : 'Salvar alterações'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {workspaceTab === 'publishing' && (
              <ContentPublishingPanel
                contentId={content.id}
                clientId={content.client.id}
                currentVersionId={content.currentVersionId}
                currentVersionNumber={content.currentVersionNumber}
                approvalStatus={content.approvalStatus}
              />
            )}

            {workspaceTab === 'versions' && (
              <div className="rounded-lg border border-border bg-card p-6">
                <ol className="relative space-y-5 border-l border-border pl-5">
                  {content.versions.map((version) => (
                    <li key={version.id} className="relative space-y-1 text-xs">
                      <span
                        className={cn(
                          'absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border',
                          version.id === content.currentVersionId
                            ? 'border-primary bg-primary'
                            : 'border-border bg-card',
                        )}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-foreground">
                          Versão v{version.versionNumber}
                        </span>
                        <Badge
                          variant={version.id === content.currentVersionId ? 'default' : 'outline'}
                        >
                          {version.id === content.currentVersionId ? 'Atual' : 'Anterior'}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">
                        Por {version.createdBy.fullName} ·{' '}
                        {new Date(version.createdAt).toLocaleString('pt-BR')} ·{' '}
                        {version.mediaAssets.length} mídia(s)
                      </p>
                      {version.changeSummary && (
                        <p className="pt-1 text-foreground">{version.changeSummary}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* Coluna Lateral: Aprovação externa + Comentários */}
        <aside className="space-y-6">
          <ContentApprovalPanel
            contentId={content.id}
            currentVersionId={content.currentVersionId}
            onStatusChanged={invalidate}
          />
        </aside>
      </div>
    </div>
  );
}
