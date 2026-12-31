import type { ApprovalStatus, ContentType, PublicationStatus, SocialPlatform } from '@revisello/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileEdit,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  PLATFORM_LABELS,
  PUBLICATION_STATUS_LABELS,
} from '@/features/contents/content-labels';
import { apiRequest } from '@/lib/api-client';

interface DashboardSummaryResponse {
  metrics: {
    activeClients: number;
    inProduction: number;
    awaitingApproval: number;
    approved: number;
    changesRequested: number;
    overdueApprovals: number;
  };
  upcomingDeliveries: Array<{
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    approvalStatus: ApprovalStatus;
    scheduledAt: string | null;
    client: { id: string; name: string };
  }>;
  upcomingPublications: Array<{
    id: string;
    title: string;
    type: ContentType;
    platform: SocialPlatform;
    publicationStatus: PublicationStatus;
    scheduledAt: string | null;
    client: { id: string; name: string };
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorName: string;
    createdAt: string;
  }>;
}

const ACTION_LABELS: Record<string, string> = {
  ORGANIZATION_CREATED: 'criou a organização',
  ORGANIZATION_UPDATED: 'atualizou configurações da organização',
  MEMBER_ROLE_UPDATED: 'alterou o papel de um membro',
  MEMBER_REMOVED: 'removeu um membro da equipe',
  INVITATION_CREATED: 'enviou um convite de equipe',
  INVITATION_ACCEPTED: 'aceitou o convite da equipe',
  CLIENT_CREATED: 'cadastrou um novo cliente',
  CLIENT_UPDATED: 'atualizou dados de um cliente',
  CLIENT_ARCHIVED: 'arquivou um cliente',
  CLIENT_RESTORED: 'restaurou um cliente',
  CONTENT_PLAN_CREATED: 'criou um planejamento editorial',
  CONTENT_CREATED: 'criou um novo conteúdo',
  CONTENT_UPDATED: 'editou um conteúdo',
  VERSION_CREATED: 'criou uma nova versão de conteúdo',
  STATUS_CHANGED: 'alterou o status de aprovação',
  MEDIA_UPLOADED: 'enviou uma mídia',
  CONTENT_SENT_FOR_APPROVAL: 'enviou conteúdo para aprovação',
  APPROVAL_GRANTED: 'aprovou um conteúdo',
  CHANGES_REQUESTED: 'solicitou alterações em um conteúdo',
  COMMENT_CREATED: 'comentou em um conteúdo',
  EXTERNAL_COMMENT_CREATED: 'deixou um comentário no portal',
  SHARE_LINK_CREATED: 'gerou um link de aprovação',
  SHARE_LINK_REVOKED: 'revogou um link de aprovação',
};

export function DashboardPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const [clientId, setClientId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const orgId = activeOrganization?.id;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'dashboard-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients({ status: 'ACTIVE', limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const summaryQuery = useQuery({
    queryKey: ['org', orgId, 'dashboard', { clientId, from, to }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () => {
      const qs = new URLSearchParams();
      if (clientId) qs.set('clientId', clientId);
      if (from) qs.set('from', new Date(`${from}T00:00:00.000Z`).toISOString());
      if (to) qs.set('to', new Date(`${to}T23:59:59.999Z`).toISOString());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiRequest<DashboardSummaryResponse>(`/dashboard/summary${suffix}`, {
        accessToken: accessToken!,
        organizationId: orgId!,
      });
    },
  });

  const metrics = summaryQuery.data?.metrics;

  const kpiCards = [
    {
      label: 'Clientes ativos',
      value: metrics?.activeClients ?? 0,
      icon: Briefcase,
      color: 'text-primary',
    },
    {
      label: 'Em produção',
      value: metrics?.inProduction ?? 0,
      icon: FileEdit,
      color: 'text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Aguardando aprovação',
      value: metrics?.awaitingApproval ?? 0,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Aprovados',
      value: metrics?.approved ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Alterações solicitadas',
      value: metrics?.changesRequested ?? 0,
      icon: RotateCcw,
      color: 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Aprovações atrasadas',
      value: metrics?.overdueApprovals ?? 0,
      icon: AlertTriangle,
      color: 'text-destructive',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard Operacional</h1>
          <p className="text-sm text-muted-foreground">
            Visão em tempo real da operação criativa de{' '}
            <span className="font-medium text-foreground">{activeOrganization?.name}</span>.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <select
            aria-label="Filtrar dashboard por cliente"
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

          <Input
            type="date"
            aria-label="Data inicial"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />

          <Input
            type="date"
            aria-label="Data final"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
      </div>

      {/* Cards de métricas */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
              <p className="mt-2 text-2xl font-bold">
                {summaryQuery.isLoading ? '—' : value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Próximas entregas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-primary" />
              Próximas entregas
            </CardTitle>
            <CardDescription>Conteúdos futuros ainda pendentes de aprovação.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!summaryQuery.data?.upcomingDeliveries.length ? (
              <p className="text-xs text-muted-foreground">Nenhuma entrega pendente prevista.</p>
            ) : (
              summaryQuery.data.upcomingDeliveries.map((item) => (
                <Link
                  key={item.id}
                  to={`/app/contents/${item.id}`}
                  className="block rounded-md border p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    <Badge className={APPROVAL_STATUS_CLASSES[item.approvalStatus]}>
                      {APPROVAL_STATUS_LABELS[item.approvalStatus]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.client.name} • {PLATFORM_LABELS[item.platform]}
                    {item.scheduledAt
                      ? ` • ${new Date(item.scheduledAt).toLocaleDateString('pt-BR')}`
                      : ''}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Próximas publicações previstas */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Próximas publicações
            </CardTitle>
            <CardDescription>Conteúdos já aprovados com data prevista.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!summaryQuery.data?.upcomingPublications.length ? (
              <p className="text-xs text-muted-foreground">Nenhuma publicação aprovada agendada.</p>
            ) : (
              summaryQuery.data.upcomingPublications.map((item) => (
                <Link
                  key={item.id}
                  to={`/app/contents/${item.id}`}
                  className="block rounded-md border p-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{item.title}</span>
                    <Badge variant="outline">
                      {PUBLICATION_STATUS_LABELS[item.publicationStatus]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.client.name} • {PLATFORM_LABELS[item.platform]}
                    {item.scheduledAt
                      ? ` • ${new Date(item.scheduledAt).toLocaleDateString('pt-BR')}`
                      : ''}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Atividades recentes */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-primary" />
              Atividades recentes
            </CardTitle>
            <CardDescription>Últimas ações da equipe e dos clientes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!summaryQuery.data?.recentActivities.length ? (
              <p className="text-xs text-muted-foreground">Nenhuma atividade registrada ainda.</p>
            ) : (
              summaryQuery.data.recentActivities.map((log) => (
                <div key={log.id} className="border-b pb-2.5 text-xs last:border-0 last:pb-0">
                  <p>
                    <span className="font-semibold">{log.actorName}</span>{' '}
                    {ACTION_LABELS[log.action] ?? log.action.toLowerCase().replace(/_/g, ' ')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString('pt-BR')}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
