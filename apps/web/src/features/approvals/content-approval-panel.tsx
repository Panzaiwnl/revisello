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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  CHANGE_REQUEST: 'Solicitação de alteração',
  APPROVAL_NOTE: 'Nota de aprovação',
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
    <div className="space-y-6">
      {/* Envio para Aprovação + Links Externos */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-primary" />
            Aprovação Externa (Portal do Cliente)
          </CardTitle>
          <CardDescription>
            Envie a versão atual para o cliente aprovar ou solicitar ajustes sem precisar criar conta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMsg && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {errorMsg}
            </div>
          )}

          {canSendForApproval && (
            <Button
              className="w-full"
              disabled={sendApprovalMutation.isPending}
              onClick={() => sendApprovalMutation.mutate()}
            >
              <Send className="h-4 w-4" />
              {sendApprovalMutation.isPending
                ? 'Gerando link...'
                : 'Enviar para aprovação e gerar link'}
            </Button>
          )}

          {generatedPortalUrl && (
            <div className="space-y-2 rounded-md border border-primary/30 bg-accent p-3">
              <p className="text-xs font-medium text-accent-foreground">
                Link seguro gerado (exibido apenas uma vez):
              </p>
              <p className="truncate font-mono text-xs text-muted-foreground">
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
                    Abrir portal
                  </Button>
                </a>
              </div>
            </div>
          )}

          {shareLinksQuery.data && shareLinksQuery.data.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">Links emitidos</p>
              {shareLinksQuery.data.map((link) => {
                const isRevoked = Boolean(link.revokedAt);
                const isExpired = new Date(link.expiresAt) <= new Date();
                return (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-2 rounded-md border p-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{link.label || 'Link de aprovação'}</p>
                      <p className="text-muted-foreground">
                        {link.accessCount} acesso(s) • Expira em{' '}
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
        </CardContent>
      </Card>

      {/* Comentários Internos e Externos */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-primary" />
            Comentários e Revisões
          </CardTitle>
          <CardDescription>
            Comentários internos jamais são exibidos no portal externo do cliente.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {!commentsQuery.data?.length ? (
              <p className="text-xs text-muted-foreground">Nenhum comentário ainda.</p>
            ) : (
              commentsQuery.data.map((comment) => {
                const isInternal = comment.type === CommentType.INTERNAL;
                return (
                  <div
                    key={comment.id}
                    className={`rounded-md border p-2.5 text-xs ${
                      isInternal ? 'border-amber-500/30 bg-amber-500/5' : 'bg-background'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {comment.authorProfile?.fullName || comment.externalAuthorName || 'Cliente'}
                      </span>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline">v{comment.contentVersion.versionNumber}</Badge>
                        <Badge variant={isInternal ? 'secondary' : 'default'}>
                          {isInternal && <Lock className="mr-1 h-2.5 w-2.5" />}
                          {COMMENT_TYPE_LABELS[comment.type]}
                        </Badge>
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-foreground">{comment.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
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
              className="space-y-2 border-t pt-3"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCommentType('INTERNAL')}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    commentType === 'INTERNAL'
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  Interno (equipe)
                </button>
                <button
                  type="button"
                  onClick={() => setCommentType('EXTERNAL')}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    commentType === 'EXTERNAL'
                      ? 'bg-primary/15 text-primary'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  Externo (cliente vê)
                </button>
              </div>
              <textarea
                rows={2}
                value={commentBody}
                onChange={(event) => setCommentBody(event.target.value)}
                placeholder={
                  commentType === 'INTERNAL'
                    ? 'Nota interna para a equipe...'
                    : 'Mensagem visível ao cliente no portal...'
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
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
        </CardContent>
      </Card>
    </div>
  );
}
