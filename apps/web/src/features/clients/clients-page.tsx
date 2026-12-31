import { ClientStatus, hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Calendar, FileText, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ClientFormModal } from './client-form-modal';
import {
  createClient,
  listClients,
  updateClient,
  type ClientRecord,
  type SaveClientPayload,
} from './clients-api';

export function ClientsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'ALL'>(ClientStatus.ACTIVE);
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
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie contas, identidades visuais e áreas dedicadas de aprovação.
          </p>
        </div>

        {canManageClients && (
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Novo cliente
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome, empresa ou segmento..."
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border bg-card p-1">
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
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === tab.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {clientsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-lg border bg-muted/40" />
          ))}
        </div>
      ) : clientsQuery.isError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Não foi possível carregar a lista de clientes.
        </div>
      ) : clients.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Briefcase className="h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 text-base font-medium">Nenhum cliente encontrado</h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {search
                ? 'Tente ajustar o termo de busca ou o filtro de status.'
                : 'Cadastre seu primeiro cliente para organizar planejamentos, conteúdos e aprovações.'}
            </p>
            {canManageClients && !search && (
              <Button className="mt-4" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Cadastrar primeiro cliente
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((client) => {
            const accentColor = client.brandIdentity?.primaryColor || '#4F46E5';
            const initials = client.name.slice(0, 2).toUpperCase();

            return (
              <Card
                key={client.id}
                className="flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {client.logoUrl ? (
                        <img
                          src={client.logoUrl}
                          alt={client.name}
                          className="h-10 w-10 rounded-lg border object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
                          style={{ backgroundColor: accentColor }}
                        >
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link
                          to={`/app/clients/${client.id}`}
                          className="block truncate font-semibold hover:text-primary"
                        >
                          {client.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {client.companyName || client.segment || 'Sem segmento informado'}
                        </p>
                      </div>
                    </div>

                    <Badge variant={client.status === ClientStatus.ACTIVE ? 'default' : 'secondary'}>
                      {client.status === ClientStatus.ACTIVE ? 'Ativo' : 'Arquivado'}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {client._count?.contentPlans ?? 0} planej.
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5" />
                      {client._count?.contents ?? 0} conteúdos
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t pt-3">
                    <Link
                      to={`/app/clients/${client.id}`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Abrir área do cliente →
                    </Link>
                    {canManageClients && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => openEditModal(client)}
                      >
                        Editar
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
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
