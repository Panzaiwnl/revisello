import { ApprovalStatus, ContentType, MediaAssetKind } from '@revisello/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Film,
  Grid3X3,
  Layers,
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
} from '@/features/contents/content-labels';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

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
      listClients(
        { status: 'ACTIVE', limit: 100 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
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

  const posts = feedQuery.data?.posts ?? [];
  const activePost = posts.find((p) => p.id === activePostId) ?? posts[0] ?? null;

  useEffect(() => {
    setSlideIdx(0);
  }, [activePost?.id]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-6">
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="editorial-eyebrow">Curadoria visual</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Prévia do feed
          </h1>
          <p className="text-sm text-muted-foreground">
            Visualize a harmonia da grade e inspecione cada post planejado.
          </p>
        </div>

        <select
          aria-label="Selecionar cliente para prévia do feed"
          value={effectiveClientId}
          onChange={(event) => {
            setSelectedClientId(event.target.value);
            setActivePostId(null);
          }}
          className="h-9 min-w-[200px] rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground"
        >
          {clientsQuery.data?.data.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </header>

      {!effectiveClientId ? (
        <div className="rounded-lg border border-dashed border-border bg-surface-subtle/60 py-16 text-center text-sm text-muted-foreground">
          Cadastre um cliente primeiro para visualizar a prévia do feed.
        </div>
      ) : feedQuery.isLoading ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-[540px] w-full rounded-lg" />
          <Skeleton className="h-[540px] w-full rounded-lg" />
        </div>
      ) : feedQuery.data ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Galeria 3xN */}
          <section className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between gap-4 border-b border-border bg-surface-subtle px-5 py-4">
              <div className="flex items-center gap-3.5">
                {feedQuery.data.client.logoUrl ? (
                  <img
                    src={feedQuery.data.client.logoUrl}
                    alt={feedQuery.data.client.name}
                    className="h-12 w-12 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-full font-display text-sm font-bold text-[#FAF8F4]"
                    style={{
                      backgroundColor:
                        feedQuery.data.client.brandIdentity?.primaryColor || '#B94C37',
                    }}
                  >
                    {feedQuery.data.client.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="font-display text-base font-semibold text-foreground">
                    {feedQuery.data.client.socialLinks?.instagram || feedQuery.data.client.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {feedQuery.data.client.companyName || feedQuery.data.client.name} ·{' '}
                    <span className="tabular-figures">{posts.length}</span> publicação(ões)
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 editorial-eyebrow">
                <Grid3X3 className="h-3.5 w-3.5 text-primary" />
                Grade 3×N
              </span>
            </div>

            {posts.length === 0 ? (
              <div className="py-20 text-center text-sm text-muted-foreground">
                Nenhum conteúdo de Instagram planejado para este cliente ainda.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 bg-border p-1">
                {posts.map((post) => {
                  const cover = post.mediaAssets[0];
                  const isCarousel =
                    post.mediaAssets.length > 1 || post.type === ContentType.CAROUSEL;
                  const isVideo =
                    post.type === ContentType.VIDEO ||
                    post.type === ContentType.REELS ||
                    cover?.kind === MediaAssetKind.VIDEO;
                  const isSelected = activePost?.id === post.id;

                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => setActivePostId(post.id)}
                      className={cn(
                        'group relative aspect-square overflow-hidden bg-surface-subtle text-left focus-visible:outline-none',
                        isSelected && 'ring-2 ring-inset ring-primary',
                      )}
                    >
                      {cover?.kind === MediaAssetKind.IMAGE && cover.signedUrl ? (
                        <img
                          src={cover.signedUrl}
                          alt={post.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-200 ease-editorial group-hover:scale-[1.03]"
                        />
                      ) : cover?.kind === MediaAssetKind.VIDEO && cover.signedUrl ? (
                        <video
                          src={cover.signedUrl}
                          muted
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-secondary/25 p-3 text-center">
                          <span className="line-clamp-3 font-display text-xs font-semibold text-foreground">
                            {post.title}
                          </span>
                        </div>
                      )}

                      <div className="absolute right-2 top-2 flex items-center gap-1">
                        {isCarousel && (
                          <span className="rounded-sm bg-foreground/75 p-1 text-background">
                            <Layers className="h-3 w-3" />
                          </span>
                        )}
                        {isVideo && (
                          <span className="rounded-sm bg-foreground/75 p-1 text-background">
                            <Film className="h-3 w-3" />
                          </span>
                        )}
                      </div>

                      <div className="absolute inset-x-0 bottom-0 bg-foreground/75 px-2.5 py-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        <p className="truncate text-xs font-medium text-background">{post.title}</p>
                        <span className="text-[10px] text-background/80">
                          {APPROVAL_STATUS_LABELS[post.approvalStatus]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Painel Lateral de Inspeção do Post Selecionado */}
          <aside className="space-y-4">
            {!activePost ? (
              <div className="rounded-lg border border-dashed border-border bg-surface-subtle/60 p-8 text-center text-xs text-muted-foreground">
                Selecione uma peça na grade para consultar detalhes.
              </div>
            ) : (
              <div className="sticky top-24 overflow-hidden rounded-lg border border-border bg-card">
                <div className="relative flex aspect-square items-center justify-center bg-[#181715]/[0.05] dark:bg-[#0D0C0B]/60">
                  {activePost.mediaAssets[slideIdx]?.kind === MediaAssetKind.IMAGE &&
                  activePost.mediaAssets[slideIdx]?.signedUrl ? (
                    <img
                      src={activePost.mediaAssets[slideIdx].signedUrl!}
                      alt={activePost.title}
                      className="h-full w-full object-contain"
                    />
                  ) : activePost.mediaAssets[slideIdx]?.kind === MediaAssetKind.VIDEO &&
                    activePost.mediaAssets[slideIdx]?.signedUrl ? (
                    <video
                      src={activePost.mediaAssets[slideIdx].signedUrl!}
                      controls
                      className="h-full w-full"
                    />
                  ) : (
                    <span className="p-6 text-xs text-muted-foreground">
                      Sem mídia visual anexada.
                    </span>
                  )}

                  {activePost.mediaAssets.length > 1 && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={slideIdx === 0}
                        onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
                        className="absolute left-2.5 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
                        aria-label="Mídia anterior"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={slideIdx === activePost.mediaAssets.length - 1}
                        onClick={() =>
                          setSlideIdx((p) => Math.min(activePost.mediaAssets.length - 1, p + 1))
                        }
                        className="absolute right-2.5 top-1/2 h-8 w-8 -translate-y-1/2 bg-card/90"
                        aria-label="Próxima mídia"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                      <span className="absolute bottom-2.5 right-2.5 rounded-sm bg-foreground/80 px-2 py-0.5 text-[10px] font-semibold text-background tabular-figures">
                        {slideIdx + 1} / {activePost.mediaAssets.length}
                      </span>
                    </>
                  )}
                </div>

                <div className="space-y-4 p-5">
                  <div className="space-y-1.5 border-b border-border pb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={APPROVAL_STATUS_CLASSES[activePost.approvalStatus]}>
                        {APPROVAL_STATUS_LABELS[activePost.approvalStatus]}
                      </Badge>
                      <Badge variant="outline">{CONTENT_TYPE_LABELS[activePost.type]}</Badge>
                    </div>
                    <h2 className="font-display text-lg font-semibold text-foreground">
                      {activePost.title}
                    </h2>
                  </div>

                  <div className="space-y-2 text-sm">
                    <p className="whitespace-pre-line leading-relaxed text-foreground/90">
                      {activePost.caption || 'Sem legenda cadastrada.'}
                    </p>
                    {activePost.hashtags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {activePost.hashtags.map((tag) => (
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

                  <div className="flex items-center justify-between border-t border-border pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-figures">
                      <Calendar className="h-3.5 w-3.5" />
                      {activePost.scheduledAt
                        ? new Date(activePost.scheduledAt).toLocaleDateString('pt-BR')
                        : 'Sem data'}
                    </span>
                    <Link to={`/app/contents/${activePost.id}`}>
                      <Button size="sm" variant="outline">
                        Abrir peça
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
