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
import { Wordmark } from '@/components/brand/wordmark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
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
import { cn } from '@/lib/utils';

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
    <article className="overflow-hidden rounded-lg border border-border bg-card">
      {/* Cabeçalho da peça */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-surface-subtle px-5 py-4 sm:px-6">
        <div className="space-y-1">
          <p className="editorial-eyebrow">
            {PLATFORM_LABELS[content.platform]} · {CONTENT_TYPE_LABELS[content.type]}
            {content.scheduledAt
              ? ` · ${new Date(content.scheduledAt).toLocaleDateString('pt-BR')}`
              : ''}
          </p>
          <h2 className="font-display text-xl font-semibold text-foreground">{content.title}</h2>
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
              className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground"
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

      {/* Palco Visual */}
      {currentMedia && (
        <div className="relative border-b border-border bg-[#181715]/[0.04] dark:bg-[#0D0C0B]/50">
          <div className="flex max-h-[560px] min-h-[280px] items-center justify-center p-4 sm:p-6">
            {currentMedia.kind === MediaAssetKind.IMAGE && currentMedia.signedUrl ? (
              <img
                src={currentMedia.signedUrl}
                alt={currentMedia.fileName}
                className="max-h-[520px] w-auto max-w-full rounded-sm object-contain shadow-editorial-sm"
              />
            ) : currentMedia.kind === MediaAssetKind.VIDEO && currentMedia.signedUrl ? (
              <video
                src={currentMedia.signedUrl}
                controls
                playsInline
                className="max-h-[520px] w-full rounded-sm"
              />
            ) : (
              <a
                href={currentMedia.signedUrl ?? '#'}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col items-center gap-2 p-8 text-sm font-medium text-primary hover:underline"
              >
                <FileText className="h-10 w-10" />
                <span>Abrir documento: {currentMedia.fileName}</span>
              </a>
            )}
          </div>

          {mediaList.length > 1 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Slide anterior"
                disabled={slideIndex === 0}
                onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
                className="absolute left-3 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Próximo slide"
                disabled={slideIndex === mediaList.length - 1}
                onClick={() => setSlideIndex((prev) => Math.min(mediaList.length - 1, prev + 1))}
                className="absolute right-3 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <div className="flex items-center justify-center gap-1.5 border-t border-border bg-card py-2.5">
                {mediaList.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={`Ir para mídia ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                    className={cn(
                      'h-2 w-2 rounded-full transition-colors',
                      idx === slideIndex ? 'bg-primary' : 'bg-border hover:bg-muted-foreground/50',
                    )}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Legenda, ações e comentários */}
      <div className="space-y-6 p-5 sm:p-6">
        {(activeVersion?.caption || (activeVersion?.hashtags?.length ?? 0) > 0) && (
          <div className="space-y-2.5">
            <p className="editorial-eyebrow">Legenda</p>
            {activeVersion?.caption && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                {activeVersion.caption}
              </p>
            )}
            {activeVersion?.hashtags && activeVersion.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeVersion.hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-sm bg-secondary/50 px-2 py-0.5 text-xs text-secondary-foreground"
                  >
                    {tag.startsWith('#') ? tag : `#${tag}`}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {actionMsg && (
          <div
            role="alert"
            className={cn(
              'rounded-md border px-4 py-3 text-sm',
              actionMsg.type === 'error'
                ? 'border-destructive/35 bg-destructive/10 text-destructive'
                : 'border-success/35 bg-success/10 text-success',
            )}
          >
            {actionMsg.text}
          </div>
        )}

        {canDecide && (
          <div className="space-y-3 border-t border-border pt-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Button
                size="lg"
                className="w-full bg-success text-success-foreground hover:bg-success/90"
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
                size="lg"
                variant="outline"
                className="w-full border-primary/40 text-primary hover:bg-primary/5"
                onClick={() => setRequestChangesOpen((prev) => !prev)}
              >
                <RotateCcw className="h-4 w-4" />
                Solicitar alteração
              </Button>
            </div>

            {requestChangesOpen && (
              <div className="space-y-3 rounded-md border border-border bg-surface-subtle p-4">
                <Label htmlFor={`changes-${content.id}`}>
                  Descreva o que precisa ser ajustado *
                </Label>
                <textarea
                  id={`changes-${content.id}`}
                  rows={3}
                  value={feedbackText}
                  onChange={(event) => setFeedbackText(event.target.value)}
                  placeholder="Ex: Ajustar a cor do título no slide 2 e encurtar o último parágrafo."
                  className="w-full rounded-md border border-input bg-card px-3.5 py-2 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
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

        {activeVersion && activeVersion.decisions.length > 0 && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="editorial-eyebrow">Decisões registradas (v{activeVersion.versionNumber})</p>
            {activeVersion.decisions.map((decision) => (
              <div
                key={decision.id}
                className="rounded-md border border-border bg-surface-subtle px-3.5 py-2.5 text-xs"
              >
                <span className="font-semibold text-foreground">{decision.approverName}</span> —{' '}
                <span className="text-muted-foreground">
                  {decision.decision === 'APPROVED' ? 'Aprovou' : 'Solicitou alterações'} em{' '}
                  {new Date(decision.decidedAt).toLocaleString('pt-BR')}
                </span>
                {decision.feedback && (
                  <p className="mt-1 text-foreground">{decision.feedback}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Comentários públicos */}
        <div className="space-y-3 border-t border-border pt-5">
          <p className="flex items-center gap-1.5 editorial-eyebrow">
            <MessageSquare className="h-3.5 w-3.5 text-primary" />
            Comentários ({content.comments.length})
          </p>

          {content.comments.length > 0 && (
            <div className="space-y-2">
              {content.comments.map((comment) => (
                <div
                  key={comment.id}
                  className="rounded-md border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{comment.authorName}</span>
                    <span className="text-[11px] text-muted-foreground tabular-figures">
                      {new Date(comment.createdAt).toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-foreground/90">{comment.body}</p>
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
              placeholder="Escreva um comentário sobre este material..."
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
      </div>
    </article>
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
      <div className="min-h-screen bg-background px-4 py-12">
        <div className="mx-auto max-w-3xl space-y-6">
          <Skeleton className="h-12 w-56" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-[440px] w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (portalQuery.isError || !portalQuery.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-3 rounded-lg border border-border bg-card p-8 text-center">
          <Wordmark size="md" />
          <h1 className="font-display text-xl font-semibold text-foreground">Link indisponível</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {portalQuery.error instanceof Error
              ? portalQuery.error.message
              : 'Este link de aprovação é inválido, expirou ou foi revogado.'}
          </p>
        </div>
      </div>
    );
  }

  const data = portalQuery.data;
  const accentColor = data.client.brandIdentity?.primaryColor || '#B94C37';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-surface-subtle/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {data.client.logoUrl ? (
              <img
                src={data.client.logoUrl}
                alt={data.client.name}
                className="h-10 w-10 shrink-0 rounded-md border border-border object-cover"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md font-display text-xs font-bold text-[#FAF8F4]"
                style={{ backgroundColor: accentColor }}
              >
                {data.client.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-semibold text-foreground">
                {data.client.name}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {data.contentPlan?.title || data.shareLink.label || 'Portal de aprovação'}
              </p>
            </div>
          </div>

          <Wordmark size="sm" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
        {/* Identificação do aprovador */}
        <section className="space-y-3 rounded-lg border border-border bg-card p-5">
          <p className="editorial-eyebrow">Identificação do aprovador</p>
          {identityError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {identityError}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="portal-name">Seu nome *</Label>
              <Input
                id="portal-name"
                placeholder="Ex: Mariana Costa"
                value={approverName}
                onChange={(event) => handleNameChange(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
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
          <p className="text-xs text-muted-foreground">
            Sua decisão é registrada com nome, data, endereço IP e navegador.{' '}
            <a
              href="/privacy"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-foreground"
            >
              Política de Privacidade
            </a>
          </p>
        </section>

        {/* Materiais para aprovação */}
        <div className="space-y-8">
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
