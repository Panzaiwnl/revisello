import {
  getNextApprovalStatuses,
  hasMinimumRole,
  MediaAssetKind,
  MemberRole,
  PublicationStatus,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileText,
  Film,
  GitBranch,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ContentApprovalPanel } from '@/features/approvals/content-approval-panel';
import { ContentPublishingPanel } from '@/features/publishing/content-publishing-panel';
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
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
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
    mutationFn: (nextStatus: import('@revisello/shared').ApprovalStatus) =>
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
    return <p className="text-sm text-muted-foreground">Carregando conteúdo...</p>;
  }

  if (contentQuery.isError || !contentQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/app/calendar" className="inline-flex items-center gap-1.5 text-sm text-primary">
          <ArrowLeft className="h-4 w-4" /> Voltar ao calendário
        </Link>
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Conteúdo não encontrado.
        </div>
      </div>
    );
  }

  const content = contentQuery.data;
  const nextStatuses = getNextApprovalStatuses(content.approvalStatus);
  const currentMedia = content.currentVersion?.mediaAssets ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/calendar"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao calendário
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className={APPROVAL_STATUS_CLASSES[content.approvalStatus]}>
            {APPROVAL_STATUS_LABELS[content.approvalStatus]}
          </Badge>
          <Badge variant="outline">v{content.currentVersionNumber}</Badge>
          <Badge variant="secondary">{PLATFORM_LABELS[content.platform]}</Badge>
          <Badge variant="secondary">{CONTENT_TYPE_LABELS[content.type]}</Badge>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Coluna principal: textos e mídias */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detalhes do conteúdo</CardTitle>
              <CardDescription>
                Cliente: <span className="font-medium text-foreground">{content.client.name}</span>
                {content.contentPlan ? ` • Planejamento: ${content.contentPlan.title}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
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
                <Label htmlFor="cd-description">Briefing / Descrição interna</Label>
                <textarea
                  id="cd-description"
                  rows={2}
                  disabled={!canEdit}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cd-caption">Legenda</Label>
                <textarea
                  id="cd-caption"
                  rows={5}
                  disabled={!canEdit}
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cd-hashtags">Hashtags (separadas por espaço)</Label>
                <Input
                  id="cd-hashtags"
                  disabled={!canEdit}
                  value={hashtagsText}
                  onChange={(event) => setHashtagsText(event.target.value)}
                  placeholder="#marketing #revisello"
                />
              </div>

              {canEdit && (
                <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
                  <Button
                    variant="outline"
                    disabled={newVersionMutation.isPending}
                    onClick={() => newVersionMutation.mutate()}
                  >
                    <GitBranch className="h-4 w-4" />
                    Criar nova versão (v{content.currentVersionNumber + 1})
                  </Button>
                  <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                    <Save className="h-4 w-4" />
                    {saveMutation.isPending ? 'Salvando...' : 'Salvar alterações'}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">
                  Mídias da versão atual (v{content.currentVersionNumber})
                </CardTitle>
                <CardDescription>
                  Upload direto para o Supabase Storage privado. Ordene slides de carrossel abaixo.
                </CardDescription>
              </div>
              {canEdit && !content.currentVersion?.isLocked && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90">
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
            </CardHeader>
            <CardContent>
              {currentMedia.length === 0 ? (
                <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                  Nenhuma mídia enviada para esta versão ainda.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {currentMedia.map((asset, idx) => (
                    <div key={asset.id} className="overflow-hidden rounded-lg border bg-background">
                      <div className="flex aspect-square items-center justify-center bg-muted/40">
                        {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                          <img
                            src={asset.signedUrl}
                            alt={asset.fileName}
                            className="h-full w-full object-cover"
                          />
                        ) : asset.kind === MediaAssetKind.VIDEO && asset.signedUrl ? (
                          <video src={asset.signedUrl} controls className="h-full w-full object-cover" />
                        ) : asset.kind === MediaAssetKind.VIDEO ? (
                          <Film className="h-8 w-8 text-muted-foreground" />
                        ) : (
                          <FileText className="h-8 w-8 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1 p-2">
                        <span className="truncate text-xs font-medium">
                          #{idx + 1} {asset.fileName}
                        </span>
                        {canEdit && (
                          <div className="flex items-center">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={idx === 0}
                              onClick={() => void handleMoveMedia(idx, -1)}
                              aria-label="Mover para esquerda"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={idx === currentMedia.length - 1}
                              onClick={() => void handleMoveMedia(idx, 1)}
                              aria-label="Mover para direita"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => void handleDeleteMedia(asset.id)}
                              aria-label="Excluir mídia"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Coluna lateral: aprovação externa, comentários, workflow e histórico de versões */}
        <div className="space-y-6">
          <ContentApprovalPanel
            contentId={content.id}
            currentVersionId={content.currentVersionId}
            onStatusChanged={invalidate}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Workflow de Aprovação</CardTitle>
              <CardDescription>Transições válidas a partir do status atual.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {canEdit && nextStatuses.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {nextStatuses.map((next) => (
                    <Button
                      key={next}
                      variant="outline"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate(next)}
                    >
                      Mover para: {APPROVAL_STATUS_LABELS[next]}
                    </Button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5 border-t pt-3">
                <Label htmlFor="cd-pub-status">Status de publicação (independente)</Label>
                <select
                  id="cd-pub-status"
                  disabled={!canManagePublication}
                  value={content.publicationStatus}
                  onChange={(event) =>
                    pubStatusMutation.mutate(event.target.value as PublicationStatus)
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {Object.values(PublicationStatus).map((pub) => (
                    <option key={pub} value={pub}>
                      {PUBLICATION_STATUS_LABELS[pub]}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          <ContentPublishingPanel
            contentId={content.id}
            clientId={content.client.id}
            currentVersionId={content.currentVersionId}
            currentVersionNumber={content.currentVersionNumber}
            approvalStatus={content.approvalStatus}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Histórico de Versões</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {content.versions.map((version) => (
                <div key={version.id} className="rounded-md border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Versão v{version.versionNumber}</span>
                    <Badge variant={version.id === content.currentVersionId ? 'default' : 'outline'}>
                      {version.id === content.currentVersionId ? 'Atual' : 'Anterior'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    Por {version.createdBy.fullName} •{' '}
                    {new Date(version.createdAt).toLocaleString('pt-BR')}
                  </p>
                  {version.changeSummary && (
                    <p className="mt-1 text-foreground">{version.changeSummary}</p>
                  )}
                  <p className="mt-1 text-muted-foreground">
                    {version.mediaAssets.length} mídia(s) vinculada(s)
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
