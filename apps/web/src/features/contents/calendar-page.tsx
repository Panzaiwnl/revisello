import {
  ApprovalStatus,
  ContentType,
  hasMinimumRole,
  MemberRole,
  PublicationStatus,
  SocialPlatform,
} from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_CLASSES,
  PUBLICATION_STATUS_LABELS,
} from './content-labels';
import {
  createContent,
  createContentPlan,
  listContentPlans,
  listContents,
  type ContentListItem,
} from './contents-api';

type ViewMode = 'month' | 'week' | 'list';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthGrid(reference: Date): Date[] {
  const firstDay = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const startOffset = firstDay.getDay();
  const gridStart = new Date(firstDay);
  gridStart.setDate(firstDay.getDate() - startOffset);

  return Array.from({ length: 42 }, (_, idx) => {
    const day = new Date(gridStart);
    day.setDate(gridStart.getDate() + idx);
    return day;
  });
}

function getWeekDays(reference: Date): Date[] {
  const start = new Date(reference);
  start.setDate(reference.getDate() - reference.getDay());
  return Array.from({ length: 7 }, (_, idx) => {
    const day = new Date(start);
    day.setDate(start.getDate() + idx);
    return day;
  });
}

export function CalendarPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [clientId, setClientId] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform | ''>('');
  const [type, setType] = useState<ContentType | ''>('');
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | ''>('');
  const [search, setSearch] = useState('');

  const [newContentOpen, setNewContentOpen] = useState(false);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Novo conteúdo state
  const [contentForm, setContentForm] = useState({
    clientId: '',
    contentPlanId: '',
    title: '',
    type: ContentType.IMAGE as ContentType,
    platform: SocialPlatform.INSTAGRAM as SocialPlatform,
    scheduledAt: '',
    caption: '',
  });

  // Novo planejamento state
  const [planForm, setPlanForm] = useState({
    clientId: '',
    title: '',
    startDate: toDateKey(new Date()),
    endDate: toDateKey(new Date(Date.now() + 30 * 86400000)),
  });

  const orgId = activeOrganization?.id;
  const canCreateContent = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.CREATOR)
    : false;
  const canCreatePlan = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.MANAGER)
    : false;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'calendar-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients({ status: 'ACTIVE', limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const plansQuery = useQuery({
    queryKey: ['org', orgId, 'content-plans', contentForm.clientId || clientId],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listContentPlans(
        { clientId: contentForm.clientId || clientId || undefined },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const contentsQuery = useQuery({
    queryKey: ['org', orgId, 'contents', { clientId, platform, type, approvalStatus, search }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listContents(
        {
          clientId: clientId || undefined,
          platform: platform || undefined,
          type: type || undefined,
          approvalStatus: approvalStatus || undefined,
          search: search || undefined,
          limit: 200,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const createContentMutation = useMutation({
    mutationFn: () =>
      createContent(
        {
          clientId: contentForm.clientId,
          contentPlanId: contentForm.contentPlanId || undefined,
          title: contentForm.title,
          type: contentForm.type,
          platform: contentForm.platform,
          scheduledAt: contentForm.scheduledAt
            ? new Date(contentForm.scheduledAt).toISOString()
            : undefined,
          caption: contentForm.caption || undefined,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: (created) => {
      setModalError(null);
      setNewContentOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'contents'] });
      navigate(`/app/contents/${created.id}`);
    },
    onError: (error) => {
      setModalError(error instanceof Error ? error.message : 'Não foi possível criar o conteúdo.');
    },
  });

  const createPlanMutation = useMutation({
    mutationFn: () =>
      createContentPlan(
        {
          clientId: planForm.clientId,
          title: planForm.title,
          startDate: new Date(`${planForm.startDate}T00:00:00.000Z`).toISOString(),
          endDate: new Date(`${planForm.endDate}T23:59:59.000Z`).toISOString(),
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
    onSuccess: () => {
      setModalError(null);
      setNewPlanOpen(false);
      setPlanForm((prev) => ({ ...prev, title: '' }));
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'content-plans'] });
    },
    onError: (error) => {
      setModalError(error instanceof Error ? error.message : 'Não foi possível criar o planejamento.');
    },
  });

  const items = useMemo(() => contentsQuery.data?.data ?? [], [contentsQuery.data]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ContentListItem[]>();
    for (const item of items) {
      if (!item.scheduledAt) continue;
      const key = toDateKey(new Date(item.scheduledAt));
      const existing = map.get(key) ?? [];
      existing.push(item);
      map.set(key, existing);
    }
    return map;
  }, [items]);

  const monthDays = useMemo(() => getMonthGrid(cursorDate), [cursorDate]);
  const weekDays = useMemo(() => getWeekDays(cursorDate), [cursorDate]);

  const shiftPeriod = (direction: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'week') {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setMonth(next.getMonth() + direction);
    }
    setCursorDate(next);
  };

  const monthLabel = cursorDate.toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendário Editorial</h1>
          <p className="text-sm text-muted-foreground">
            Planeje, filtre e acompanhe a produção criativa por cliente e período.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreatePlan && (
            <Button
              variant="outline"
              onClick={() => {
                setModalError(null);
                setNewPlanOpen(true);
              }}
            >
              <FolderPlus className="h-4 w-4" />
              Novo planejamento
            </Button>
          )}
          {canCreateContent && (
            <Button
              onClick={() => {
                setModalError(null);
                setNewContentOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Novo conteúdo
            </Button>
          )}
        </div>
      </div>

      {/* Filtros + Seletor de visualização */}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar conteúdo..."
              className="pl-8"
            />
          </div>

          <select
            aria-label="Filtrar por cliente"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todos os clientes</option>
            {clientsQuery.data?.data.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por plataforma"
            value={platform}
            onChange={(event) => setPlatform(event.target.value as SocialPlatform | '')}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todas as plataformas</option>
            {Object.values(SocialPlatform).map((p) => (
              <option key={p} value={p}>
                {PLATFORM_LABELS[p]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo"
            value={type}
            onChange={(event) => setType(event.target.value as ContentType | '')}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todos os tipos</option>
            {Object.values(ContentType).map((t) => (
              <option key={t} value={t}>
                {CONTENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por status"
            value={approvalStatus}
            onChange={(event) => setApprovalStatus(event.target.value as ApprovalStatus | '')}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            <option value="">Todos os status</option>
            {Object.values(ApprovalStatus).map((s) => (
              <option key={s} value={s}>
                {APPROVAL_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
          <div className="flex items-center gap-2">
            {viewMode !== 'list' && (
              <>
                <Button variant="outline" size="icon" onClick={() => shiftPeriod(-1)} aria-label="Período anterior">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-36 text-center text-sm font-medium capitalize">
                  {monthLabel}
                </span>
                <Button variant="outline" size="icon" onClick={() => shiftPeriod(1)} aria-label="Próximo período">
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setCursorDate(new Date())}>
                  Hoje
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-md border p-0.5">
            {(
              [
                { id: 'month', label: 'Mês', icon: CalendarIcon },
                { id: 'week', label: 'Semana', icon: CalendarIcon },
                { id: 'list', label: 'Lista', icon: List },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                  viewMode === id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Visão Mensal / Semanal */}
      {viewMode !== 'list' ? (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="grid grid-cols-7 border-b bg-muted/40">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-xs font-medium text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y">
            {(viewMode === 'month' ? monthDays : weekDays).map((day) => {
              const key = toDateKey(day);
              const dayItems = itemsByDate.get(key) ?? [];
              const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
              const isToday = key === toDateKey(new Date());

              return (
                <div
                  key={key}
                  className={`min-h-28 p-2 ${
                    !isCurrentMonth && viewMode === 'month' ? 'bg-muted/20 text-muted-foreground' : ''
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                        isToday ? 'bg-primary text-primary-foreground' : ''
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {dayItems.map((item) => {
                      const pubHighlight =
                        item.publicationStatus === PublicationStatus.FAILED ||
                        item.publicationStatus === PublicationStatus.PUBLISHED ||
                        item.publicationStatus === PublicationStatus.PROCESSING ||
                        item.publicationStatus === PublicationStatus.SCHEDULED;
                      const cardClasses = pubHighlight
                        ? PUBLICATION_STATUS_CLASSES[item.publicationStatus]
                        : APPROVAL_STATUS_CLASSES[item.approvalStatus];
                      const statusLabel = pubHighlight
                        ? PUBLICATION_STATUS_LABELS[item.publicationStatus]
                        : APPROVAL_STATUS_LABELS[item.approvalStatus];

                      return (
                        <Link
                          key={item.id}
                          to={`/app/contents/${item.id}`}
                          className={`block truncate rounded border px-1.5 py-1 text-xs font-medium transition-opacity hover:opacity-80 ${cardClasses}`}
                          title={`${item.title} — ${item.client.name} (${statusLabel})`}
                        >
                          {item.title}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Visão em Lista */
        <Card>
          <CardContent className="p-0">
            {contentsQuery.isLoading ? (
              <p className="p-6 text-sm text-muted-foreground">Carregando conteúdos...</p>
            ) : items.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">
                Nenhum conteúdo encontrado com os filtros atuais.
              </p>
            ) : (
              <div className="divide-y">
                {items.map((item) => (
                  <Link
                    key={item.id}
                    to={`/app/contents/${item.id}`}
                    className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.client.name} • {PLATFORM_LABELS[item.platform]} •{' '}
                        {CONTENT_TYPE_LABELS[item.type]} • v{item.currentVersionNumber}
                        {item.scheduledAt
                          ? ` • ${new Date(item.scheduledAt).toLocaleDateString('pt-BR')}`
                          : ' • Sem data prevista'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className={APPROVAL_STATUS_CLASSES[item.approvalStatus]}>
                        {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                      </Badge>
                      {item.publicationStatus !== PublicationStatus.UNSCHEDULED && (
                        <Badge className={PUBLICATION_STATUS_CLASSES[item.publicationStatus]}>
                          {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                        </Badge>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Novo Conteúdo */}
      {newContentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-lg">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">Novo conteúdo</h2>
              <Button variant="ghost" size="icon" onClick={() => setNewContentOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {modalError && (
              <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {modalError}
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                createContentMutation.mutate();
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="nc-client">Cliente *</Label>
                <select
                  id="nc-client"
                  required
                  value={contentForm.clientId}
                  onChange={(event) =>
                    setContentForm((prev) => ({
                      ...prev,
                      clientId: event.target.value,
                      contentPlanId: '',
                    }))
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Selecione um cliente</option>
                  {clientsQuery.data?.data.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nc-title">Título *</Label>
                <Input
                  id="nc-title"
                  required
                  placeholder="Ex: Carrossel — Bastidores da Torrefação"
                  value={contentForm.title}
                  onChange={(event) =>
                    setContentForm((prev) => ({ ...prev, title: event.target.value }))
                  }
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nc-platform">Plataforma</Label>
                  <select
                    id="nc-platform"
                    value={contentForm.platform}
                    onChange={(event) =>
                      setContentForm((prev) => ({
                        ...prev,
                        platform: event.target.value as SocialPlatform,
                      }))
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {Object.values(SocialPlatform).map((p) => (
                      <option key={p} value={p}>
                        {PLATFORM_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="nc-type">Formato</Label>
                  <select
                    id="nc-type"
                    value={contentForm.type}
                    onChange={(event) =>
                      setContentForm((prev) => ({
                        ...prev,
                        type: event.target.value as ContentType,
                      }))
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {Object.values(ContentType).map((t) => (
                      <option key={t} value={t}>
                        {CONTENT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nc-date">Data prevista</Label>
                  <Input
                    id="nc-date"
                    type="datetime-local"
                    value={contentForm.scheduledAt}
                    onChange={(event) =>
                      setContentForm((prev) => ({ ...prev, scheduledAt: event.target.value }))
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="nc-plan">Planejamento (opcional)</Label>
                  <select
                    id="nc-plan"
                    value={contentForm.contentPlanId}
                    onChange={(event) =>
                      setContentForm((prev) => ({ ...prev, contentPlanId: event.target.value }))
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">Sem planejamento</option>
                    {plansQuery.data?.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nc-caption">Legenda inicial (opcional)</Label>
                <textarea
                  id="nc-caption"
                  rows={3}
                  value={contentForm.caption}
                  onChange={(event) =>
                    setContentForm((prev) => ({ ...prev, caption: event.target.value }))
                  }
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="Escreva a legenda ou rascunho de texto..."
                />
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button type="button" variant="outline" onClick={() => setNewContentOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createContentMutation.isPending}>
                  {createContentMutation.isPending ? 'Criando...' : 'Criar e editar'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Novo Planejamento */}
      {newPlanOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-lg">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-semibold">Novo planejamento editorial</h2>
              <Button variant="ghost" size="icon" onClick={() => setNewPlanOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {modalError && (
              <div className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {modalError}
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                createPlanMutation.mutate();
              }}
              className="mt-4 space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="np-client">Cliente *</Label>
                <select
                  id="np-client"
                  required
                  value={planForm.clientId}
                  onChange={(event) =>
                    setPlanForm((prev) => ({ ...prev, clientId: event.target.value }))
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Selecione um cliente</option>
                  {clientsQuery.data?.data.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="np-title">Título *</Label>
                <Input
                  id="np-title"
                  required
                  placeholder="Ex: Planejamento Março 2026"
                  value={planForm.title}
                  onChange={(event) =>
                    setPlanForm((prev) => ({ ...prev, title: event.target.value }))
                  }
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="np-start">Início *</Label>
                  <Input
                    id="np-start"
                    type="date"
                    required
                    value={planForm.startDate}
                    onChange={(event) =>
                      setPlanForm((prev) => ({ ...prev, startDate: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="np-end">Término *</Label>
                  <Input
                    id="np-end"
                    type="date"
                    required
                    value={planForm.endDate}
                    onChange={(event) =>
                      setPlanForm((prev) => ({ ...prev, endDate: event.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t pt-3">
                <Button type="button" variant="outline" onClick={() => setNewPlanOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createPlanMutation.isPending}>
                  {createPlanMutation.isPending ? 'Criando...' : 'Criar planejamento'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
