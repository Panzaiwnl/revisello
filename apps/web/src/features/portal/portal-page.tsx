import { ApprovalStatus, MediaAssetKind } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  MessageSquare,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getPublicPortal,
  portalAddComment,
  portalApproveContent,
  portalRequestChanges,
  type PortalResponse,
} from '@/features/approvals/approvals-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
} from '@/features/contents/content-labels';

type PortalContentItem = PortalResponse['contents'][number];

function PortalContentCard({
  token,
  content,
  approverName,
  approverEmail,
  onEnsureIdentity,
  onUpdated,
}: {
  token: string;
  content: PortalContentItem;
  approverName: string;
  approverEmail: string;
  onEnsureIdentity: () => boolean;
  onUpdated: () => void;
}) {
  const [selectedVersionId, setSelectedVersionId] = useState(
    content.currentVersionId ?? content.versions[0]?.id ?? '',
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [requestChangesOpen, setRequestChangesOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [actionMsg, setActionMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  const activeVersion =
    content.versions.find((v) => v.id === selectedVersionId) ?? content.versions[0];
  const mediaList = activeVersion?.mediaAssets ?? [];
  const currentMedia = mediaList[slideIndex] ?? mediaList[0] ?? null;

  const isLatestVersion = activeVersion?.id === content.currentVersionId;
  const canDecide =
    content.approvalStatus === ApprovalStatus.AWAITING_APPROVAL && Boolean(isLatestVersion);

  const approveMutation = useMutation({
    mutationFn: () =>
      portalApproveContent(token, content.id, {
        contentVersionId: activeVersion!.id,
        approverName: approverName.trim(),
        approverEmail: approverEmail.trim() || undefined,
        feedback: feedbackText.trim() || undefined,
      }),
    onSuccess: () => {
      setActionMsg({ type: 'success', text: 'Conteúdo aprovado com sucesso!' });
      setFeedbackText('');
      onUpdated();
    },
    onError: (error) => {
      setActionMsg({
        type: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível aprovar.',
      });
    },
  });

  const changesMutation = useMutation({
    mutationFn: () =>
      portalRequestChanges(token, content.id, {
        contentVersionId: activeVersion!.id,
        approverName: approverName.trim(),
        approverEmail: approverEmail.trim() || undefined,
        feedback: feedbackText.trim(),
      }),
    onSuccess: () => {
      setActionMsg({ type: 'success', text: 'Solicitação de alteração enviada à equipe.' });
      setFeedbackText('');
      setRequestChangesOpen(false);
      onUpdated();
    },
    onError: (error) => {
      setActionMsg({
        type: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível enviar solicitação.',
      });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      portalAddComment(token, content.id, {
        contentVersionId: activeVersion!.id,
        authorName: approverName.trim(),
        authorEmail: approverEmail.trim() || undefined,
        body: commentText.trim(),
      }),
    onSuccess: () => {
      setCommentText('');
      setActionMsg(null);
      onUpdated();
    },
    onError: (error) => {
      setActionMsg({
        type: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível enviar comentário.',
      });
    },
  });

  return (
    <Card className="overflow-hidden">
      <CardContent className="space-y-4 p-4 sm:p-6">
        {/* Cabeçalho do conteúdo */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{content.title}</h2>
            <p className="text-xs text-muted-foreground">
              {PLATFORM_LABELS[content.platform]} • {CONTENT_TYPE_LABELS[content.type]}
              {content.scheduledAt
                ? ` • Previsto para ${new Date(content.scheduledAt).toLocaleDateString('pt-BR')}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {content.versions.length > 1 && (
              <select
                aria-label="Selecionar versão"
                value={activeVersion?.id ?? ''}
                onChange={(event) => {
                  setSelectedVersionId(event.target.value);
                  setSlideIndex(0);
                }}
                className="h-7 rounded-md border border-input bg-background px-2 text-xs"
              >
                {content.versions.map((version) => (
                  <option key={version.id} value={version.id}>
                    Versão v{version.versionNumber}
                  </option>
                ))}
              </select>
            )}
            <Badge className={APPROVAL_STATUS_CLASSES[content.approvalStatus]}>
              {APPROVAL_STATUS_LABELS[content.approvalStatus]}
            </Badge>
          </div>
        </div>

        {/* Visualizador de Mídia / Carrossel */}
        {currentMedia && (
          <div className="relative overflow-hidden rounded-lg border bg-black/5">
            <div className="flex max-h-[520px] min-h-[260px] items-center justify-center bg-muted/40">
              {currentMedia.kind === MediaAssetKind.IMAGE && currentMedia.signedUrl ? (
                <img
                  src={currentMedia.signedUrl}
                  alt={currentMedia.fileName}
                  className="max-h-[520px] w-full object-contain"
                />
              ) : currentMedia.kind === MediaAssetKind.VIDEO && currentMedia.signedUrl ? (
                <video
                  src={currentMedia.signedUrl}
                  controls
                  playsInline
                  className="max-h-[520px] w-full"
                />
              ) : (
                <a
                  href={currentMedia.signedUrl ?? '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center gap-2 p-8 text-sm text-primary hover:underline"
                >
                  <FileText className="h-10 w-10" />
                  <span>Abrir documento: {currentMedia.fileName}</span>
                </a>
              )}
            </div>

            {mediaList.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Slide anterior"
                  disabled={slideIndex === 0}
                  onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo slide"
                  disabled={slideIndex === mediaList.length - 1}
                  onClick={() =>
                    setSlideIndex((prev) => Math.min(mediaList.length - 1, prev + 1))
                  }
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-background/90 p-2 shadow disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="flex items-center justify-center gap-1.5 py-2">
                  {mediaList.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-label={`Ir para mídia ${idx + 1}`}
                      onClick={() => setSlideIndex(idx)}
                      className={`h-2 w-2 rounded-full transition-colors ${
                        idx === slideIndex ? 'bg-primary' : 'bg-muted-foreground/30'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Legenda e Hashtags */}
        {(activeVersion?.caption || (activeVersion?.hashtags?.length ?? 0) > 0) && (
          <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
            {activeVersion?.caption && (
              <p className="whitespace-pre-line leading-relaxed">{activeVersion.caption}</p>
            )}
            {activeVersion?.hashtags && activeVersion.hashtags.length > 0 && (
              <p className="text-xs font-medium text-primary">
                {activeVersion.hashtags.join(' ')}
              </p>
            )}
          </div>
        )}

        {actionMsg && (
          <div
            role="alert"
            className={`rounded-md border px-3 py-2 text-sm ${
              actionMsg.type === 'error'
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {actionMsg.text}
          </div>
        )}

        {/* Ações de Aprovação */}
        {canDecide && (
          <div className="space-y-3 border-t pt-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
                disabled={approveMutation.isPending}
                onClick={() => {
                  if (!onEnsureIdentity()) return;
                  approveMutation.mutate();
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                {approveMutation.isPending
                  ? 'Aprovando...'
                  : `Aprovar versão v${activeVersion?.versionNumber}`}
              </Button>

              <Button
                variant="outline"
                className="w-full border-rose-500/40 text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                onClick={() => setRequestChangesOpen((prev) => !prev)}
              >
                <RotateCcw className="h-4 w-4" />
                Solicitar alteração
              </Button>
            </div>

            {requestChangesOpen && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <Label htmlFor={`changes-${content.id}`}>Descreva o que precisa ser ajustado *</Label>
                <textarea
                  id={`changes-${content.id}`}
                  rows={3}
                  value={feedbackText}
                  onChange={(event) => setFeedbackText(event.target.value)}
                  placeholder="Ex: Ajustar a cor do botão no slide 2 e encurtar o último parágrafo."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRequestChangesOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={changesMutation.isPending || feedbackText.trim().length < 3}
                    onClick={() => {
                      if (!onEnsureIdentity()) return;
                      changesMutation.mutate();
                    }}
                  >
                    {changesMutation.isPending ? 'Enviando...' : 'Confirmar pedido de alteração'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Histórico de Decisões da versão */}
        {activeVersion && activeVersion.decisions.length > 0 && (
          <div className="space-y-1.5 border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">
              Decisões registradas (v{activeVersion.versionNumber})
            </p>
            {activeVersion.decisions.map((decision) => (
              <div key={decision.id} className="rounded-md bg-muted/50 px-3 py-2 text-xs">
                <span className="font-semibold">{decision.approverName}</span> —{' '}
                <span>
                  {decision.decision === 'APPROVED' ? 'Aprovou' : 'Solicitou alterações'}
                </span>{' '}
                em {new Date(decision.decidedAt).toLocaleString('pt-BR')}
                {decision.feedback && <p className="mt-1 text-foreground">{decision.feedback}</p>}
              </div>
            ))}
          </div>
        )}

        {/* Comentários Públicos */}
        <div className="space-y-3 border-t pt-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5" />
            Comentários ({content.comments.length})
          </p>

          {content.comments.length > 0 && (
            <div className="space-y-2">
              {content.comments.map((comment) => (
                <div key={comment.id} className="rounded-md border px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{comment.authorName}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(comment.createdAt).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line">{comment.body}</p>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!commentText.trim()) return;
              if (!onEnsureIdentity()) return;
              commentMutation.mutate();
            }}
            className="flex gap-2"
          >
            <Input
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              placeholder="Escreva um comentário..."
            />
            <Button
              type="submit"
              size="icon"
              disabled={commentMutation.isPending || !commentText.trim()}
              aria-label="Enviar comentário"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

export function PortalPage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();

  const [approverName, setApproverName] = useState(() => {
    try {
      return window.sessionStorage?.getItem?.('revisello-approver-name') ?? '';
    } catch {
      return '';
    }
  });
  const [approverEmail, setApproverEmail] = useState(() => {
    try {
      return window.sessionStorage?.getItem?.('revisello-approver-email') ?? '';
    } catch {
      return '';
    }
  });
  const [identityError, setIdentityError] = useState<string | null>(null);

  const portalQuery = useQuery({
    queryKey: ['public-portal', token],
    enabled: Boolean(token),
    queryFn: () => getPublicPortal(token!),
    retry: false,
  });

  const handleNameChange = (value: string) => {
    setApproverName(value);
    setIdentityError(null);
    try {
      window.sessionStorage?.setItem?.('revisello-approver-name', value);
    } catch {
      // ignore
    }
  };

  const handleEmailChange = (value: string) => {
    setApproverEmail(value);
    try {
      window.sessionStorage?.setItem?.('revisello-approver-email', value);
    } catch {
      // ignore
    }
  };

  const ensureIdentity = (): boolean => {
    if (approverName.trim().length < 2) {
      setIdentityError('Informe seu nome antes de aprovar, solicitar alterações ou comentar.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    setIdentityError(null);
    return true;
  };

  if (portalQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-sm text-muted-foreground">
        Carregando materiais para aprovação...
      </div>
    );
  }

  if (portalQuery.isError || !portalQuery.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-xl border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold">Link indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {portalQuery.error instanceof Error
              ? portalQuery.error.message
              : 'Este link de aprovação é inválido, expirou ou foi revogado.'}
          </p>
        </div>
      </div>
    );
  }

  const data = portalQuery.data;
  const accentColor = data.client.brandIdentity?.primaryColor || '#4F46E5';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            {data.client.logoUrl ? (
              <img
                src={data.client.logoUrl}
                alt={data.client.name}
                className="h-9 w-9 rounded-lg border object-cover"
              />
            ) : (
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: accentColor }}
              >
                {data.client.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-sm font-semibold">{data.client.name}</h1>
              <p className="text-xs text-muted-foreground">
                {data.contentPlan?.title || data.shareLink.label || 'Portal de Aprovação'}
              </p>
            </div>
          </div>

          <span className="text-xs font-semibold text-primary">Revisello</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        {/* Identificação do aprovador */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              Identifique-se para registrar suas aprovações e comentários:
            </p>
            {identityError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {identityError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="portal-name">Seu nome *</Label>
                <Input
                  id="portal-name"
                  placeholder="Ex: Mariana Costa"
                  value={approverName}
                  onChange={(event) => handleNameChange(event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="portal-email">Seu e-mail (opcional)</Label>
                <Input
                  id="portal-email"
                  type="email"
                  placeholder="mariana@empresa.com.br"
                  value={approverEmail}
                  onChange={(event) => handleEmailChange(event.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Lista de conteúdos do link */}
        <div className="space-y-6">
          {data.contents.map((content) => (
            <PortalContentCard
              key={content.id}
              token={token!}
              content={content}
              approverName={approverName}
              approverEmail={approverEmail}
              onEnsureIdentity={ensureIdentity}
              onUpdated={() => {
                void queryClient.invalidateQueries({ queryKey: ['public-portal', token] });
              }}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
