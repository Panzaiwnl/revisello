import { CommentType, hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MessageSquare,
  Send,
  ShieldOff,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  createContentComment,
  listContentComments,
  listShareLinks,
  revokeShareLink,
  sendContentForApproval,
} from './approvals-api';

const COMMENT_TYPE_LABELS: Record<CommentType, string> = {
  INTERNAL: 'Interno',
  EXTERNAL: 'Externo',
  CHANGE_REQUEST: 'Ajuste',
  APPROVAL_NOTE: 'Aprovação',
};

export function ContentApprovalPanel({
  contentId,
  currentVersionId,
  onStatusChanged,
}: {
  contentId: string;
  currentVersionId: string | null;
  onStatusChanged: () => void;
}) {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [generatedPortalUrl, setGeneratedPortalUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [commentType, setCommentType] = useState<'INTERNAL' | 'EXTERNAL'>('INTERNAL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const orgId = activeOrganization?.id;
  const canSendForApproval = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;
  const canComment = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.CREATOR)
    : false;

  const shareLinksQuery = useQuery({
    queryKey: ['org', orgId, 'share-links', contentId],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listShareLinks({ contentId }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const commentsQuery = useQuery({
    queryKey: ['org', orgId, 'comments', contentId],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listContentComments(contentId, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const sendApprovalMutation = useMutation({
    mutationFn: () =>
      sendContentForApproval(
        contentId,
        { createShareLink: true, expiresInDays: 7 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: (res) => {
      setErrorMsg(null);
      if (res.shareToken) {
        setGeneratedPortalUrl(`${window.location.origin}/p/${res.shareToken}`);
      }
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'share-links', contentId] });
      onStatusChanged();
    },
    onError: (error) => {
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao enviar para aprovação.');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (shareLinkId: string) =>
      revokeShareLink(shareLinkId, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'share-links', contentId] });
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      createContentComment(
        contentId,
        {
          body: commentBody,
          type: commentType,
          contentVersionId: currentVersionId ?? undefined,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: () => {
      setCommentBody('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'comments', contentId] });
    },
    onError: (error) => {
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao enviar comentário.');
    },
  });

  const handleCopy = async () => {
    if (!generatedPortalUrl) return;
    await navigator.clipboard.writeText(generatedPortalUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Comentários e Revisões */}
      <section className="rounded-lg border border-border bg-card p-5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            <h3 className="font-display text-sm font-semibold text-foreground">
              Comentários e revisões
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground tabular-figures">
            {commentsQuery.data?.length ?? 0}
          </span>
        </div>

        <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
          {!commentsQuery.data?.length ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Nenhum comentário registrado nesta peça.
            </p>
          ) : (
            commentsQuery.data.map((comment) => {
              const isInternal = comment.type === CommentType.INTERNAL;
              return (
                <div
                  key={comment.id}
                  className={cn(
                    'rounded-md border p-3 text-xs',
                    isInternal
                      ? 'border-warning/30 bg-warning/[0.05]'
                      : 'border-border bg-surface-subtle/60',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {comment.authorProfile?.fullName || comment.externalAuthorName || 'Cliente'}
                    </span>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline" className="text-[10px]">
                        v{comment.contentVersion.versionNumber}
                      </Badge>
                      <Badge variant={isInternal ? 'warning' : 'secondary'} className="text-[10px]">
                        {isInternal && <Lock className="h-2.5 w-2.5" />}
                        {COMMENT_TYPE_LABELS[comment.type]}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line leading-relaxed text-foreground/90">
                    {comment.body}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted-foreground tabular-figures">
                    {new Date(comment.createdAt).toLocaleString('pt-BR')}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {canComment && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!commentBody.trim()) return;
              commentMutation.mutate();
            }}
            className="mt-4 space-y-2.5 border-t border-border pt-4"
          >
            <div className="flex items-center gap-1 rounded-md border border-border bg-surface-subtle p-0.5">
              <button
                type="button"
                onClick={() => setCommentType('INTERNAL')}
                className={cn(
                  'flex-1 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                  commentType === 'INTERNAL'
                    ? 'bg-card text-foreground shadow-editorial-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Interno (equipe)
              </button>
              <button
                type="button"
                onClick={() => setCommentType('EXTERNAL')}
                className={cn(
                  'flex-1 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
                  commentType === 'EXTERNAL'
                    ? 'bg-card text-foreground shadow-editorial-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Externo (cliente)
              </button>
            </div>
            <textarea
              rows={2}
              value={commentBody}
              onChange={(event) => setCommentBody(event.target.value)}
              placeholder={
                commentType === 'INTERNAL'
                  ? 'Nota interna para a equipe...'
                  : 'Mensagem visível no portal do cliente...'
              }
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
            />
            <Button
              type="submit"
              size="sm"
              className="w-full"
              disabled={commentMutation.isPending || !commentBody.trim()}
            >
              {commentMutation.isPending ? 'Enviando...' : 'Adicionar comentário'}
            </Button>
          </form>
        )}
      </section>

      {/* Portal Externo do Cliente */}
      <section className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-border pb-3">
          <Link2 className="h-4 w-4 text-primary" />
          <h3 className="font-display text-sm font-semibold text-foreground">
            Portal do cliente
          </h3>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        {canSendForApproval && (
          <Button
            className="w-full"
            size="sm"
            disabled={sendApprovalMutation.isPending}
            onClick={() => sendApprovalMutation.mutate()}
          >
            <Send className="h-3.5 w-3.5" />
            {sendApprovalMutation.isPending
              ? 'Gerando link...'
              : 'Enviar para aprovação e gerar link'}
          </Button>
        )}

        {generatedPortalUrl && (
          <div className="space-y-2.5 rounded-md border border-primary/30 bg-primary/[0.05] p-3">
            <p className="text-xs font-semibold text-foreground">
              Link seguro gerado (exibido uma única vez):
            </p>
            <p className="truncate font-mono text-[11px] text-muted-foreground">
              {generatedPortalUrl}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
              <a href={generatedPortalUrl} target="_blank" rel="noreferrer">
                <Button variant="ghost" size="sm">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir
                </Button>
              </a>
            </div>
          </div>
        )}

        {shareLinksQuery.data && shareLinksQuery.data.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="editorial-eyebrow">Links emitidos</p>
            {shareLinksQuery.data.map((link) => {
              const isRevoked = Boolean(link.revokedAt);
              const isExpired = new Date(link.expiresAt) <= new Date();
              return (
                <div
                  key={link.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-subtle/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {link.label || 'Link de aprovação'}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-figures">
                      {link.accessCount} acesso(s) · Expira em{' '}
                      {new Date(link.expiresAt).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  {isRevoked ? (
                    <Badge variant="secondary">Revogado</Badge>
                  ) : isExpired ? (
                    <Badge variant="outline">Expirado</Badge>
                  ) : (
                    canSendForApproval && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive"
                        onClick={() => revokeMutation.mutate(link.id)}
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revogar
                      </Button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
