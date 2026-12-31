import { ClientStatus, hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Briefcase,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { listContents } from '@/features/contents/contents-api';
import { cn } from '@/lib/utils';
import { ClientFormModal } from './client-form-modal';
import {
  createClient,
  listClients,
  updateClient,
  type ClientRecord,
  type SaveClientPayload,
} from './clients-api';

type ClientsViewMode = 'grid' | 'list';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function ClientsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'ALL'>(ClientStatus.ACTIVE);
  const [viewMode, setViewMode] = useState<ClientsViewMode>('grid');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const orgId = activeOrganization?.id;
  const canManageClients = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', { search, status: statusFilter }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients(
        { search, status: statusFilter, page: 1, limit: 50 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  // Dados reais de conteúdos para compor indicadores operacionais por cliente
  const contentsQuery = useQuery({
    queryKey: ['org', orgId, 'clients-operational-counts'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listContents({ limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const operationalByClient = useMemo(() => {
    const map = new Map<string, { pendingContents: number; pendingApprovals: number }>();
    for (const item of contentsQuery.data?.data ?? []) {
      const current = map.get(item.clientId) ?? { pendingContents: 0, pendingApprovals: 0 };
      if (
        item.approvalStatus === 'DRAFT' ||
        item.approvalStatus === 'IN_PRODUCTION' ||
        item.approvalStatus === 'INTERNAL_REVIEW'
      ) {
        current.pendingContents += 1;
      }
      if (
        item.approvalStatus === 'AWAITING_APPROVAL' ||
        item.approvalStatus === 'CHANGES_REQUESTED'
      ) {
        current.pendingApprovals += 1;
      }
      map.set(item.clientId, current);
    }
    return map;
  }, [contentsQuery.data?.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: SaveClientPayload) => {
      const auth = { accessToken: accessToken!, organizationId: orgId! };
      return editingClient
        ? updateClient(editingClient.id, payload, auth)
        : createClient(payload, auth);
    },
    onSuccess: () => {
      setFormError(null);
      setModalOpen(false);
      setEditingClient(null);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'clients'] });
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Não foi possível salvar o cliente.');
    },
  });

  const openCreateModal = () => {
    setEditingClient(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: ClientRecord) => {
    setEditingClient(client);
    setFormError(null);
    setModalOpen(true);
  };

  const clients = clientsQuery.data?.data ?? [];

  return (
    <div className="mx-auto max-w-[1320px] space-y-8">
      {/* Cabeçalho Editorial */}
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="editorial-eyebrow">Portfólio do estúdio</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Clientes
          </h1>
          <p className="text-sm text-muted-foreground">
            Identidades de marca, ritmos de entrega e aprovações organizadas por conta.
          </p>
        </div>

        {canManageClients && (
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Novo cliente
          </Button>
        )}
      </header>

      {/* Barra de busca, filtro de status e alternância Grade / Lista */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por marca, empresa ou segmento..."
            className="h-9 pl-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5">
            {(
              [
                { value: ClientStatus.ACTIVE, label: 'Ativos' },
                { value: ClientStatus.ARCHIVED, label: 'Arquivados' },
                { value: 'ALL', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={cn(
                  'rounded-sm px-3 py-1 text-xs font-medium transition-colors duration-150',
                  statusFilter === tab.value
                    ? 'bg-card text-foreground shadow-editorial-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Visualização em portfólio"
              aria-pressed={viewMode === 'grid'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors duration-150',
                viewMode === 'grid'
                  ? 'bg-card text-foreground shadow-editorial-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Portfólio</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Visualização em lista"
              aria-pressed={viewMode === 'list'}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium transition-colors duration-150',
                viewMode === 'list'
                  ? 'bg-card text-foreground shadow-editorial-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Estados de carregamento, erro, vazio e conteúdo */}
      {clientsQuery.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-border bg-card p-5">
              <Skeleton className="h-14 w-14 rounded-md" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="mt-4 h-10 w-full" />
            </div>
          ))}
        </div>
      ) : clientsQuery.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          Não foi possível carregar o portfólio de clientes.
        </div>
      ) : clients.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-subtle/60 px-6 py-16 text-center">
          <Briefcase className="h-8 w-8 text-muted-foreground/70" />
          <h2 className="mt-3 font-display text-lg font-semibold text-foreground">
            Nenhum cliente encontrado
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {search
              ? 'Ajuste o termo de busca ou altere o filtro de status.'
              : 'Cadastre a primeira marca para organizar calendários, mídias e aprovações.'}
          </p>
          {canManageClients && !search && (
            <Button className="mt-5" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Cadastrar primeiro cliente
            </Button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Visualização em Portfólio Criativo */
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((client) => {
            const brandColor = client.brandIdentity?.primaryColor || '#B94C37';
            const secondaryColor = client.brandIdentity?.secondaryColor;
            const initials = getInitials(client.name);
            const ops = operationalByClient.get(client.id) ?? {
              pendingContents: 0,
              pendingApprovals: 0,
            };

            return (
              <article
                key={client.id}
                className="group flex flex-col justify-between overflow-hidden rounded-lg border border-border bg-card transition-colors duration-200 ease-editorial hover:border-foreground/30"
              >
                {/* Faixa sutil de assinatura cromática da marca */}
                <div className="flex h-1.5 w-full">
                  <div className="flex-1" style={{ backgroundColor: brandColor }} />
                  {secondaryColor && (
                    <div className="w-1/4" style={{ backgroundColor: secondaryColor }} />
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to={`/app/clients/${client.id}`}
                        className="flex min-w-0 items-center gap-3.5"
                      >
                        {client.logoUrl ? (
                          <img
                            src={client.logoUrl}
                            alt={client.name}
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-border/60 font-display text-sm font-bold tracking-tight text-[#FAF8F4]"
                            style={{ backgroundColor: brandColor }}
                          >
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                            {client.name}
                          </h2>
                          <p className="truncate text-xs text-muted-foreground">
                            {client.segment || client.companyName || 'Segmento não informado'}
                          </p>
                        </div>
                      </Link>

                      <Badge
                        variant={client.status === ClientStatus.ACTIVE ? 'success' : 'secondary'}
                        className="shrink-0"
                      >
                        {client.status === ClientStatus.ACTIVE ? 'Ativo' : 'Arquivado'}
                      </Badge>
                    </div>

                    {client.companyName && client.segment && (
                      <p className="truncate text-xs text-muted-foreground">{client.companyName}</p>
                    )}

                    {/* Indicadores operacionais da conta */}
                    <div className="grid grid-cols-3 divide-x divide-border border-y border-border py-3 text-center">
                      <div className="px-2">
                        <p className="font-display text-lg font-semibold text-foreground tabular-figures">
                          {ops.pendingContents}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Pendentes</p>
                      </div>
                      <div className="px-2">
                        <p
                          className={cn(
                            'font-display text-lg font-semibold tabular-figures',
                            ops.pendingApprovals > 0 ? 'text-primary' : 'text-foreground',
                          )}
                        >
                          {ops.pendingApprovals}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Aprovações</p>
                      </div>
                      <div className="px-2">
                        <p className="font-display text-lg font-semibold text-foreground tabular-figures">
                          {client._count?.contents ?? 0}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Total peças</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <Link
                      to={`/app/clients/${client.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-foreground transition-colors hover:text-primary"
                    >
                      Abrir dossiê
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>

                    {canManageClients && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground"
                        onClick={() => openEditModal(client)}
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Visualização em Lista Compacta */
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-subtle text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Segmento</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Pendentes</th>
                <th className="px-4 py-3 text-right">Aprovações</th>
                <th className="px-4 py-3 text-right">Peças</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((client) => {
                const brandColor = client.brandIdentity?.primaryColor || '#B94C37';
                const ops = operationalByClient.get(client.id) ?? {
                  pendingContents: 0,
                  pendingApprovals: 0,
                };
                return (
                  <tr
                    key={client.id}
                    className="transition-colors duration-150 hover:bg-surface-subtle/70"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to={`/app/clients/${client.id}`}
                        className="flex items-center gap-3 font-medium text-foreground hover:text-primary"
                      >
                        {client.logoUrl ? (
                          <img
                            src={client.logoUrl}
                            alt={client.name}
                            loading="lazy"
                            className="h-8 w-8 shrink-0 rounded-sm border border-border object-cover"
                          />
                        ) : (
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm font-display text-[11px] font-bold text-[#FAF8F4]"
                            style={{ backgroundColor: brandColor }}
                          >
                            {getInitials(client.name)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-semibold">
                            {client.name}
                          </p>
                          {client.companyName && (
                            <p className="truncate text-xs text-muted-foreground">
                              {client.companyName}
                            </p>
                          )}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {client.segment || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={client.status === ClientStatus.ACTIVE ? 'success' : 'secondary'}
                      >
                        {client.status === ClientStatus.ACTIVE ? 'Ativo' : 'Arquivado'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-display text-sm font-semibold tabular-figures">
                      {ops.pendingContents}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-display text-sm font-semibold tabular-figures',
                        ops.pendingApprovals > 0 ? 'text-primary' : 'text-foreground',
                      )}
                    >
                      {ops.pendingApprovals}
                    </td>
                    <td className="px-4 py-3 text-right font-display text-sm text-muted-foreground tabular-figures">
                      {client._count?.contents ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link to={`/app/clients/${client.id}`}>
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
                            Abrir
                          </Button>
                        </Link>
                        {canManageClients && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-muted-foreground"
                            onClick={() => openEditModal(client)}
                          >
                            Editar
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ClientFormModal
        open={modalOpen}
        initialClient={editingClient}
        isSaving={saveMutation.isPending}
        errorMessage={formError}
        onClose={() => {
          setModalOpen(false);
          setEditingClient(null);
          setFormError(null);
        }}
        onSubmit={(payload) => saveMutation.mutate(payload)}
      />
    </div>
  );
}
