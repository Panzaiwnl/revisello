import { hasMinimumRole, MediaAssetKind, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Film, FolderOpen, Image as ImageIcon, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { listClients } from '@/features/clients/clients-api';
import { deleteMediaAsset, listMediaLibrary } from '@/features/contents/contents-api';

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

  const orgId = activeOrganization?.id;
  const canDelete = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'library-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients({ status: 'ALL', limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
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
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Biblioteca de Arquivos</h1>
        <p className="text-sm text-muted-foreground">
          Consulte mídias enviadas para clientes e conteúdos no Supabase Storage privado.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar arquivo..."
            className="pl-9"
          />
        </div>

        <select
          aria-label="Filtrar por cliente"
          value={clientId}
          onChange={(event) => setClientId(event.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">Todos os tipos</option>
          <option value={MediaAssetKind.IMAGE}>Imagens</option>
          <option value={MediaAssetKind.VIDEO}>Vídeos</option>
          <option value={MediaAssetKind.DOCUMENT}>Documentos (PDF)</option>
        </select>
      </div>

      {mediaQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando arquivos...</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <FolderOpen className="h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 text-base font-medium">Nenhum arquivo encontrado</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Os arquivos enviados dentro dos conteúdos aparecerão organizados aqui.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((asset) => (
            <Card key={asset.id} className="overflow-hidden">
              <div className="flex aspect-square items-center justify-center bg-muted/50">
                {asset.kind === MediaAssetKind.IMAGE && asset.signedUrl ? (
                  <img
                    src={asset.signedUrl}
                    alt={asset.fileName}
                    className="h-full w-full object-cover"
                  />
                ) : asset.kind === MediaAssetKind.VIDEO ? (
                  <Film className="h-10 w-10 text-muted-foreground" />
                ) : asset.kind === MediaAssetKind.DOCUMENT ? (
                  <FileText className="h-10 w-10 text-muted-foreground" />
                ) : (
                  <ImageIcon className="h-10 w-10 text-muted-foreground" />
                )}
              </div>
              <CardContent className="space-y-2 p-3">
                <p className="truncate text-sm font-medium" title={asset.fileName}>
                  {asset.fileName}
                </p>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="truncate">{asset.client?.name}</span>
                  <Badge variant="outline">{formatBytes(asset.sizeBytes)}</Badge>
                </div>
                <div className="flex items-center justify-end gap-1 border-t pt-2">
                  {asset.signedUrl && (
                    <a href={asset.signedUrl} target="_blank" rel="noreferrer">
                      <Button variant="ghost" size="icon" aria-label="Abrir arquivo">
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </a>
                  )}
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Excluir arquivo"
                      onClick={() => deleteMutation.mutate(asset.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
