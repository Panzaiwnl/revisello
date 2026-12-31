import { hasMinimumRole, MediaAssetKind, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Search,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { listClients } from '@/features/clients/clients-api';
import { deleteMediaAsset, listMediaLibrary } from '@/features/contents/contents-api';
import { cn } from '@/lib/utils';

type LibraryViewMode = 'grid' | 'list';

const KIND_LABELS: Record<MediaAssetKind, string> = {
  IMAGE: 'Imagem',
  VIDEO: 'Vídeo',
  DOCUMENT: 'Documento',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function LibraryPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [clientId, setClientId] = useState('');
  const [kind, setKind] = useState<MediaAssetKind | ''>('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<LibraryViewMode>('grid');

  const orgId = activeOrganization?.id;
  const canDelete = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'library-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients(
        { status: 'ALL', limit: 100 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const mediaQuery = useQuery({
    queryKey: ['org', orgId, 'media', { clientId, kind, search }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listMediaLibrary(
        {
          clientId: clientId || undefined,
          kind: kind || undefined,
          search: search || undefined,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const deleteMutation = useMutation({
    mutationFn: (assetId: string) =>
      deleteMediaAsset(assetId, { accessToken: accessToken!, organizationId: orgId! }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'media'] });
    },
  });

  const items = mediaQuery.data?.data ?? [];

  return (
    <div className="mx-auto max-w-[1360px] space-y-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="editorial-eyebrow">Acervo criativo</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Biblioteca
          </h1>
          <p className="text-sm text-muted-foreground">
            Imagens, vídeos e documentos organizados por marca e peça editorial.
          </p>
        </div>

        <div
          className="flex items-center gap-0.5 self-start rounded-md border border-border bg-surface-subtle p-0.5 sm:self-auto"
          role="group"
          aria-label="Modo de visualização"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'grid'
                ? 'bg-card text-foreground shadow-editorial-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grade
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'list'
                ? 'bg-card text-foreground shadow-editorial-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <List className="h-3.5 w-3.5" />
            Lista
          </button>
        </div>
      </header>

      {/* Filtros compactos */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar arquivo..."
            className="h-9 pl-9 text-xs"
          />
        </div>

        <select
          aria-label="Filtrar por cliente"
          value={clientId}
          onChange={(event) => setClientId(event.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground"
        >
          <option value="">Todos os clientes</option>
          {clientsQuery.data?.data.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por tipo de mídia"
          value={kind}
          onChange={(event) => setKind(event.target.value as MediaAssetKind | '')}
          className="h-9 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground"
        >
          <option value="">Todos os tipos</option>
          <option value={MediaAssetKind.IMAGE}>Imagens</option>
          <option value={MediaAssetKind.VIDEO}>Vídeos</option>
          <option value={MediaAssetKind.DOCUMENT}>Documentos (PDF)</option>
        </select>
      </div>

      {mediaQuery.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <Skeleton className="aspect-[4/3] w-full rounded-md" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : mediaQuery.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Não foi possível carregar os arquivos da biblioteca.
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-subtle/60 px-6 py-16 text-center">
          <FolderOpen className="h-8 w-8 text-muted-foreground/70" />
          <h2 className="mt-3 font-display text-lg font-semibold text-foreground">
            Nenhum material encontrado
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            As imagens, vídeos e documentos anexados aos conteúdos aparecerão organizados aqui.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((asset) => (
            <article
              key={asset.id}
              className="group overflow-hidden rounded-lg border border-border bg-card transition-colors duration-150 hover:border-foreground/30"
            >
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-surface-subtle">
                {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                  <img
                    src={asset.signedUrl}
                    alt={asset.fileName}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-200 ease-editorial group-hover:scale-[1.03]"
                  />
                ) : asset.kind === MediaAssetKind.VIDEO ? (
                  <Film className="h-9 w-9 text-muted-foreground/70" />
                ) : asset.kind === MediaAssetKind.DOCUMENT ? (
                  <FileText className="h-9 w-9 text-muted-foreground/70" />
                ) : (
                  <ImageIcon className="h-9 w-9 text-muted-foreground/70" />
                )}
                <Badge
                  variant="secondary"
                  className="absolute left-2 top-2 bg-card/90 text-[10px] backdrop-blur-[2px]"
                >
                  {KIND_LABELS[asset.kind]}
                </Badge>
              </div>

              <div className="space-y-2 p-3.5">
                <p
                  className="truncate font-display text-sm font-semibold text-foreground"
                  title={asset.fileName}
                >
                  {asset.fileName}
                </p>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{asset.client?.name ?? 'Sem cliente'}</span>
                  <span className="shrink-0 tabular-figures">{formatBytes(asset.sizeBytes)}</span>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-2.5">
                  {asset.content ? (
                    <Link
                      to={`/app/contents/${asset.content.id}`}
                      className="truncate text-[11px] font-medium text-primary hover:underline"
                    >
                      {asset.content.title}
                    </Link>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">Acervo geral</span>
                  )}

                  <div className="flex shrink-0 items-center gap-0.5">
                    {asset.signedUrl && (
                      <a href={asset.signedUrl} target="_blank" rel="noreferrer">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Abrir arquivo"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        aria-label="Excluir arquivo"
                        onClick={() => deleteMutation.mutate(asset.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        /* Visualização em Lista */
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                <th className="px-4 py-3">Arquivo</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3 text-right">Tamanho</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((asset) => (
                <tr
                  key={asset.id}
                  className="transition-colors duration-150 hover:bg-surface-subtle/70"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-border bg-surface-subtle">
                        {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                          <img
                            src={asset.signedUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : asset.kind === MediaAssetKind.VIDEO ? (
                          <Film className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <FileText className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{asset.fileName}</p>
                        {asset.content && (
                          <Link
                            to={`/app/contents/${asset.content.id}`}
                            className="truncate text-xs text-primary hover:underline"
                          >
                            {asset.content.title}
                          </Link>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline">{KIND_LABELS[asset.kind]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {asset.client?.name ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground tabular-figures">
                    {formatBytes(asset.sizeBytes)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {asset.signedUrl && (
                        <a href={asset.signedUrl} target="_blank" rel="noreferrer">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label="Abrir arquivo"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </a>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          aria-label="Excluir arquivo"
                          onClick={() => deleteMutation.mutate(asset.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
