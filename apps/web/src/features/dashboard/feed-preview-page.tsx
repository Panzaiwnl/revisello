import { ApprovalStatus, ContentType, MediaAssetKind } from '@revisello/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Film, Grid3X3, Layers, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
} from '@/features/contents/content-labels';
import { apiRequest } from '@/lib/api-client';

interface FeedPreviewResponse {
  client: {
    id: string;
    name: string;
    companyName: string | null;
    logoUrl: string | null;
    socialLinks: { instagram?: string } | null;
    brandIdentity: { primaryColor?: string } | null;
  };
  posts: Array<{
    id: string;
    title: string;
    type: ContentType;
    approvalStatus: ApprovalStatus;
    scheduledAt: string | null;
    caption: string | null;
    hashtags: string[];
    mediaAssets: Array<{
      id: string;
      fileName: string;
      kind: MediaAssetKind;
      signedUrl: string | null;
    }>;
  }>;
}

export function FeedPreviewPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const [selectedClientId, setSelectedClientId] = useState('');
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);

  const orgId = activeOrganization?.id;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'feed-preview'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients({ status: 'ACTIVE', limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const effectiveClientId = selectedClientId || clientsQuery.data?.data[0]?.id || '';

  const feedQuery = useQuery({
    queryKey: ['org', orgId, 'feed-preview', effectiveClientId],
    enabled: Boolean(accessToken && orgId && effectiveClientId),
    queryFn: () =>
      apiRequest<FeedPreviewResponse>(`/feed-preview/${effectiveClientId}`, {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  const activePost = feedQuery.data?.posts.find((p) => p.id === activePostId) ?? null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Prévia do Feed (Instagram)</h1>
          <p className="text-sm text-muted-foreground">
            Simule visualmente como os conteúdos planejados ficarão organizados na grade 3xN.
          </p>
        </div>

        <select
          aria-label="Selecionar cliente para prévia do feed"
          value={effectiveClientId}
          onChange={(event) => {
            setSelectedClientId(event.target.value);
            setActivePostId(null);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          {clientsQuery.data?.data.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </div>

      {!effectiveClientId ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Cadastre um cliente primeiro para visualizar a prévia do feed.
          </CardContent>
        </Card>
      ) : feedQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando prévia do feed...</p>
      ) : feedQuery.data ? (
        <Card className="overflow-hidden">
          {/* Cabeçalho estilo perfil Instagram */}
          <div className="flex items-center gap-4 border-b p-5">
            {feedQuery.data.client.logoUrl ? (
              <img
                src={feedQuery.data.client.logoUrl}
                alt={feedQuery.data.client.name}
                className="h-16 w-16 rounded-full border object-cover"
              />
            ) : (
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold text-white"
                style={{
                  backgroundColor: feedQuery.data.client.brandIdentity?.primaryColor || '#4F46E5',
                }}
              >
                {feedQuery.data.client.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-base font-semibold">
                {feedQuery.data.client.socialLinks?.instagram || feedQuery.data.client.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {feedQuery.data.client.companyName || feedQuery.data.client.name} •{' '}
                {feedQuery.data.posts.length} publicação(ões) planejada(s)
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 border-b py-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Grid3X3 className="h-3.5 w-3.5" />
            Grade do Feed
          </div>

          {feedQuery.data.posts.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Nenhum conteúdo de Instagram planejado para este cliente ainda.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1 bg-border p-1">
              {feedQuery.data.posts.map((post) => {
                const cover = post.mediaAssets[0];
                const isCarousel = post.mediaAssets.length > 1 || post.type === ContentType.CAROUSEL;
                const isVideo =
                  post.type === ContentType.VIDEO ||
                  post.type === ContentType.REELS ||
                  cover?.kind === MediaAssetKind.VIDEO;

                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => {
                      setActivePostId(post.id);
                      setSlideIdx(0);
                    }}
                    className="group relative aspect-square overflow-hidden bg-card text-left"
                  >
                    {cover?.kind === MediaAssetKind.IMAGE && cover.signedUrl ? (
                      <img
                        src={cover.signedUrl}
                        alt={post.title}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : cover?.kind === MediaAssetKind.VIDEO && cover.signedUrl ? (
                      <video
                        src={cover.signedUrl}
                        muted
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-muted/40 p-3 text-center">
                        <span className="line-clamp-3 text-xs font-medium text-foreground">
                          {post.title}
                        </span>
                      </div>
                    )}

                    <div className="absolute right-2 top-2 flex items-center gap-1">
                      {isCarousel && (
                        <span className="rounded bg-black/60 p-1 text-white">
                          <Layers className="h-3.5 w-3.5" />
                        </span>
                      )}
                      {isVideo && (
                        <span className="rounded bg-black/60 p-1 text-white">
                          <Film className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <p className="truncate text-xs font-medium text-white">{post.title}</p>
                      <span className="text-[10px] text-white/80">
                        {APPROVAL_STATUS_LABELS[post.approvalStatus]}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      ) : null}

      {/* Modal de visualização individual do post */}
      {activePost && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-xl border bg-card shadow-xl md:grid-cols-2">
            <div className="relative flex min-h-[300px] items-center justify-center bg-black">
              {activePost.mediaAssets[slideIdx]?.kind === MediaAssetKind.IMAGE &&
              activePost.mediaAssets[slideIdx]?.signedUrl ? (
                <img
                  src={activePost.mediaAssets[slideIdx].signedUrl!}
                  alt={activePost.title}
                  className="max-h-[75vh] w-full object-contain"
                />
              ) : activePost.mediaAssets[slideIdx]?.kind === MediaAssetKind.VIDEO &&
                activePost.mediaAssets[slideIdx]?.signedUrl ? (
                <video
                  src={activePost.mediaAssets[slideIdx].signedUrl!}
                  controls
                  className="max-h-[75vh] w-full"
                />
              ) : (
                <span className="p-6 text-sm text-white/70">Sem mídia visual anexada.</span>
              )}

              {activePost.mediaAssets.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={slideIdx === 0}
                    onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-black disabled:opacity-40"
                    aria-label="Mídia anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={slideIdx === activePost.mediaAssets.length - 1}
                    onClick={() =>
                      setSlideIdx((p) => Math.min(activePost.mediaAssets.length - 1, p + 1))
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-black disabled:opacity-40"
                    aria-label="Próxima mídia"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-col justify-between overflow-y-auto p-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b pb-3">
                  <div>
                    <h2 className="font-semibold">{activePost.title}</h2>
                    <Badge className={`mt-1 ${APPROVAL_STATUS_CLASSES[activePost.approvalStatus]}`}>
                      {APPROVAL_STATUS_LABELS[activePost.approvalStatus]}
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setActivePostId(null)}
                    aria-label="Fechar prévia"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                <div className="space-y-2 text-sm">
                  <p className="whitespace-pre-line">
                    {activePost.caption || 'Sem legenda cadastrada.'}
                  </p>
                  {activePost.hashtags.length > 0 && (
                    <p className="text-xs font-medium text-primary">
                      {activePost.hashtags.join(' ')}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t pt-3">
                <span className="text-xs text-muted-foreground">
                  {activePost.scheduledAt
                    ? `Previsto: ${new Date(activePost.scheduledAt).toLocaleDateString('pt-BR')}`
                    : 'Sem data definida'}
                </span>
                <Link to={`/app/contents/${activePost.id}`}>
                  <Button size="sm" variant="outline">
                    Abrir conteúdo
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
