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
  ArrowUpRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderPlus,
  Image as ImageIcon,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { listClients } from '@/features/clients/clients-api';
import { cn } from '@/lib/utils';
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
  getContentById,
  listContentPlans,
  listContents,
  type ContentListItem,
} from './contents-api';

type ViewMode = 'month' | 'week' | 'list';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const APPROVAL_DOT_CLASS: Record<ApprovalStatus, string> = {
  DRAFT: 'bg-muted-foreground',
  IN_PRODUCTION: 'bg-accent',
  INTERNAL_REVIEW: 'bg-secondary-foreground/60',
  AWAITING_APPROVAL: 'bg-warning',
  CHANGES_REQUESTED: 'bg-primary',
  APPROVED: 'bg-success',
  ARCHIVED: 'bg-muted-foreground/50',
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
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
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [clientId, setClientId] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform | ''>('');
  const [type, setType] = useState<ContentType | ''>('');
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | ''>('');
  const [search, setSearch] = useState('');

  const [selectedItem, setSelectedItem] = useState<ContentListItem | null>(null);
  const [newContentOpen, setNewContentOpen] = useState(false);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === 'content') {
      setNewContentOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  const [contentForm, setContentForm] = useState({
    clientId: '',
    contentPlanId: '',
    title: '',
    type: ContentType.IMAGE as ContentType,
    platform: SocialPlatform.INSTAGRAM as SocialPlatform,
    scheduledAt: '',
    caption: '',
  });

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

  const hasFilters = Boolean(clientId || platform || type || approvalStatus || search);

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'calendar-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients(
        { status: 'ACTIVE', limit: 100 },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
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

  const detailQuery = useQuery({
    queryKey: ['org', orgId, 'content', selectedItem?.id],
    enabled: Boolean(accessToken && orgId && selectedItem?.id),
    queryFn: () =>
      getContentById(selectedItem!.id, { accessToken: accessToken!, organizationId: orgId! }),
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
      setModalError(
        error instanceof Error ? error.message : 'Não foi possível criar o planejamento.',
      );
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

  const detail = detailQuery.data;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Cabeçalho Editorial */}
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="editorial-eyebrow">Planejamento</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Calendário Editorial
          </h1>
          <p className="text-sm text-muted-foreground">
            Grade visual de entregas, horários e status de aprovação e publicação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreatePlan && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setModalError(null);
                setNewPlanOpen(true);
              }}
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Novo planejamento
            </Button>
          )}
          {canCreateContent && (
            <Button
              size="sm"
              onClick={() => {
                setModalError(null);
                setNewContentOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Novo conteúdo
            </Button>
          )}
        </div>
      </header>

      {/* Filtros compactos + controle de período e visualização */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar conteúdo..."
              className="h-9 pl-8 text-xs"
            />
          </div>

          <select
            aria-label="Filtrar por cliente"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:border-primary focus-visible:outline-none"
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
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:border-primary focus-visible:outline-none"
          >
            <option value="">Todas as redes</option>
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
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:border-primary focus-visible:outline-none"
          >
            <option value="">Todos os formatos</option>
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
            className="h-9 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground focus-visible:border-primary focus-visible:outline-none"
          >
            <option value="">Todos os status</option>
            {Object.values(ApprovalStatus).map((s) => (
              <option key={s} value={s}>
                {APPROVAL_STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 text-xs text-muted-foreground"
              onClick={() => {
                setClientId('');
                setPlatform('');
                setType('');
                setApprovalStatus('');
                setSearch('');
              }}
            >
              <X className="h-3.5 w-3.5" />
              Limpar
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {viewMode !== 'list' && (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => shiftPeriod(-1)}
                  aria-label="Período anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-40 text-center font-display text-base font-semibold capitalize text-foreground">
                  {monthLabel}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => shiftPeriod(1)}
                  aria-label="Próximo período"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setCursorDate(new Date())}
                >
                  Hoje
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5">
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
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs font-medium transition-colors duration-150',
                  viewMode === id
                    ? 'bg-card text-foreground shadow-editorial-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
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
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-7 border-b border-border bg-surface-subtle">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-border">
              {(viewMode === 'month' ? monthDays : weekDays).map((day) => {
                const key = toDateKey(day);
                const dayItems = itemsByDate.get(key) ?? [];
                const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
                const isToday = key === toDateKey(new Date());

                return (
                  <div
                    key={key}
                    className={cn(
                      'p-2 transition-colors',
                      viewMode === 'week' ? 'min-h-[380px]' : 'min-h-[136px]',
                      !isCurrentMonth && viewMode === 'month' && 'bg-surface-subtle/60',
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={cn(
                          'inline-flex h-6 min-w-6 items-center justify-center rounded-sm px-1 font-display text-xs font-semibold tabular-figures',
                          isToday
                            ? 'bg-primary text-primary-foreground'
                            : !isCurrentMonth && viewMode === 'month'
                              ? 'text-muted-foreground/60'
                              : 'text-foreground',
                        )}
                      >
                        {day.getDate()}
                      </span>
                      {dayItems.length > 0 && (
                        <span className="text-[10px] text-muted-foreground tabular-figures">
                          {dayItems.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {dayItems.map((item) => {
                        const timeLabel = formatTime(item.scheduledAt);
                        const hasPubStatus =
                          item.publicationStatus !== PublicationStatus.UNSCHEDULED;
                        const isSelected = selectedItem?.id === item.id;

                        if (viewMode === 'week') {
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedItem(item)}
                              className={cn(
                                'group block w-full overflow-hidden rounded-md border bg-card text-left transition-colors duration-150 hover:border-foreground/30',
                                isSelected ? 'border-primary ring-1 ring-primary' : 'border-border',
                              )}
                            >
                              <div className="relative aspect-[4/3] w-full bg-surface-subtle">
                                {item.coverUrl ? (
                                  <img
                                    src={item.coverUrl}
                                    alt={item.title}
                                    loading="lazy"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <ImageIcon className="h-4 w-4 text-muted-foreground/50" />
                                  </div>
                                )}
                                <span className="absolute left-1.5 top-1.5 rounded-sm bg-card/90 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-foreground">
                                  {PLATFORM_LABELS[item.platform]}
                                </span>
                              </div>
                              <div className="space-y-1 p-2">
                                <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground group-hover:text-primary">
                                  {item.title}
                                </p>
                                <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                                  <span className="truncate">{item.client.name}</span>
                                  {timeLabel && (
                                    <span className="shrink-0 tabular-figures">{timeLabel}</span>
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[9px] font-medium',
                                      APPROVAL_STATUS_CLASSES[item.approvalStatus],
                                    )}
                                  >
                                    {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                                  </span>
                                  {hasPubStatus && (
                                    <span
                                      className={cn(
                                        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[9px] font-medium',
                                        PUBLICATION_STATUS_CLASSES[item.publicationStatus],
                                      )}
                                    >
                                      {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className={cn(
                              'group flex w-full items-center gap-2 rounded-sm border bg-surface-subtle/60 p-1.5 text-left transition-colors duration-150 hover:border-foreground/30 hover:bg-card',
                              isSelected ? 'border-primary bg-card' : 'border-border/80',
                            )}
                            title={`${item.title} — ${item.client.name}`}
                          >
                            {item.coverUrl ? (
                              <img
                                src={item.coverUrl}
                                alt=""
                                loading="lazy"
                                className="h-8 w-8 shrink-0 rounded-[3px] border border-border object-cover"
                              />
                            ) : (
                              <span
                                className={cn(
                                  'h-2 w-2 shrink-0 rounded-full',
                                  APPROVAL_DOT_CLASS[item.approvalStatus],
                                )}
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11px] font-semibold leading-tight text-foreground group-hover:text-primary">
                                {item.title}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                <span className="truncate">{PLATFORM_LABELS[item.platform]}</span>
                                {timeLabel && (
                                  <>
                                    <span>·</span>
                                    <span className="shrink-0 tabular-figures">{timeLabel}</span>
                                  </>
                                )}
                              </div>
                            </div>
                            {hasPubStatus && (
                              <span
                                className={cn(
                                  'h-1.5 w-1.5 shrink-0 rounded-full',
                                  item.publicationStatus === PublicationStatus.PUBLISHED
                                    ? 'bg-success'
                                    : item.publicationStatus === PublicationStatus.FAILED
                                      ? 'bg-destructive'
                                      : 'bg-accent',
                                )}
                                title={PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Visão em Lista Editorial */
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {contentsQuery.isLoading ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-foreground">
                Nenhum conteúdo encontrado com os filtros atuais.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ajuste os filtros ou crie uma nova peça editorial.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className={cn(
                    'flex w-full flex-col gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-surface-subtle sm:flex-row sm:items-center sm:justify-between',
                    selectedItem?.id === item.id && 'bg-surface-subtle',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-border bg-surface-subtle">
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <ImageIcon className="h-4 w-4 text-muted-foreground/60" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-foreground">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {item.client.name} · {PLATFORM_LABELS[item.platform]} ·{' '}
                        {CONTENT_TYPE_LABELS[item.type]} · v{item.currentVersionNumber}
                        {item.scheduledAt
                          ? ` · ${new Date(item.scheduledAt).toLocaleDateString('pt-BR')} às ${formatTime(item.scheduledAt)}`
                          : ' · Sem data prevista'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <Badge className={APPROVAL_STATUS_CLASSES[item.approvalStatus]}>
                      {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                    </Badge>
                    {item.publicationStatus !== PublicationStatus.UNSCHEDULED && (
                      <Badge className={PUBLICATION_STATUS_CLASSES[item.publicationStatus]}>
                        {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                      </Badge>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Painel Lateral de Inspeção de Conteúdo */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-foreground/25"
          onClick={() => setSelectedItem(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes do conteúdo"
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-editorial-md"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border px-6 py-4">
              <div className="min-w-0 pr-3">
                <p className="editorial-eyebrow text-primary">{selectedItem.client.name}</p>
                <h2 className="mt-1 truncate font-display text-lg font-semibold text-foreground">
                  {selectedItem.title}
                </h2>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => setSelectedItem(null)}
                aria-label="Fechar painel lateral"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Prévia visual */}
              <div className="overflow-hidden rounded-md border border-border bg-surface-subtle">
                {selectedItem.coverUrl ? (
                  <img
                    src={selectedItem.coverUrl}
                    alt={selectedItem.title}
                    className="max-h-72 w-full object-contain bg-surface-subtle"
                  />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-2 text-muted-foreground">
                    <ImageIcon className="h-6 w-6 opacity-60" />
                    <span className="text-xs">Sem mídia anexada nesta versão</span>
                  </div>
                )}
              </div>

              {/* Badges e metadados */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge className={APPROVAL_STATUS_CLASSES[selectedItem.approvalStatus]}>
                  {APPROVAL_STATUS_LABELS[selectedItem.approvalStatus]}
                </Badge>
                {selectedItem.publicationStatus !== PublicationStatus.UNSCHEDULED && (
                  <Badge className={PUBLICATION_STATUS_CLASSES[selectedItem.publicationStatus]}>
                    {PUBLICATION_STATUS_LABELS[selectedItem.publicationStatus]}
                  </Badge>
                )}
                <Badge variant="outline">v{selectedItem.currentVersionNumber}</Badge>
              </div>

              <dl className="grid grid-cols-2 gap-4 border-y border-border py-4 text-xs">
                <div>
                  <dt className="editorial-eyebrow">Rede social</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {PLATFORM_LABELS[selectedItem.platform]}
                  </dd>
                </div>
                <div>
                  <dt className="editorial-eyebrow">Formato</dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {CONTENT_TYPE_LABELS[selectedItem.type]}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="editorial-eyebrow">Agendamento</dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-medium text-foreground tabular-figures">
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    {selectedItem.scheduledAt
                      ? new Date(selectedItem.scheduledAt).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Sem data definida'}
                  </dd>
                </div>
              </dl>

              {/* Legenda */}
              <div className="space-y-1.5">
                <p className="editorial-eyebrow">Legenda</p>
                {detailQuery.isLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : detail?.currentVersion?.caption || selectedItem.latestCaption ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {detail?.currentVersion?.caption || selectedItem.latestCaption}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">Nenhuma legenda cadastrada ainda.</p>
                )}
              </div>

              {detail?.currentVersion?.hashtags && detail.currentVersion.hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detail.currentVersion.hashtags.map((tag) => (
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

            <div className="border-t border-border bg-surface-subtle p-4">
              <Link to={`/app/contents/${selectedItem.id}`} className="block">
                <Button className="w-full">
                  Abrir revisão completa
                  <ArrowUpRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Modal Novo Conteúdo */}
      {newContentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/35 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-editorial-md">
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <p className="editorial-eyebrow text-primary">Planejamento</p>
                <h2 className="mt-0.5 font-display text-xl font-semibold text-foreground">
                  Novo conteúdo
                </h2>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setNewContentOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {modalError && (
              <div className="mt-4 rounded-md border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {modalError}
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                createContentMutation.mutate();
              }}
              className="mt-5 space-y-4"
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
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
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
                    className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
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
                    className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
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
                    className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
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
                  className="w-full rounded-md border border-input bg-card px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                  placeholder="Escreva a legenda ou rascunho de texto..."
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/35 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-editorial-md">
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <p className="editorial-eyebrow text-primary">Planejamento</p>
                <h2 className="mt-0.5 font-display text-xl font-semibold text-foreground">
                  Novo planejamento editorial
                </h2>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setNewPlanOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {modalError && (
              <div className="mt-4 rounded-md border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {modalError}
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                createPlanMutation.mutate();
              }}
              className="mt-5 space-y-4"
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
                  className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground"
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

              <div className="flex justify-end gap-2 border-t border-border pt-4">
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
