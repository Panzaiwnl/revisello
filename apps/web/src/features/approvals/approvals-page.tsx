import { ApprovalRequestStatus } from '@revisello/shared';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { listClients } from '@/features/clients/clients-api';
import {
  APPROVAL_STATUS_CLASSES,
  APPROVAL_STATUS_LABELS,
  CONTENT_TYPE_LABELS,
  PLATFORM_LABELS,
} from '@/features/contents/content-labels';
import { listApprovals } from './approvals-api';

export function ApprovalsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const [status, setStatus] = useState<ApprovalRequestStatus | ''>(ApprovalRequestStatus.PENDING);
  const [clientId, setClientId] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const orgId = activeOrganization?.id;

  const clientsQuery = useQuery({
    queryKey: ['org', orgId, 'clients', 'approvals-filter'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listClients({ status: 'ACTIVE', limit: 100 }, { accessToken: accessToken!, organizationId: orgId! }),
  });

  const approvalsQuery = useQuery({
    queryKey: ['org', orgId, 'approvals', { status, clientId, overdueOnly }],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      listApprovals(
        {
          status: status || undefined,
          clientId: clientId || undefined,
          overdueOnly,
        },
        { accessToken: accessToken!, organizationId: orgId! },
      ),
  });

  const items = approvalsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Central de Aprovações</h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe solicitações pendentes, atrasadas, aprovadas e pedidos de alteração.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: ApprovalRequestStatus.PENDING, label: 'Pendentes' },
              { value: ApprovalRequestStatus.CHANGES_REQUESTED, label: 'Alterações' },
              { value: ApprovalRequestStatus.APPROVED, label: 'Aprovados' },
              { value: '', label: 'Todos' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value || 'ALL'}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                status === tab.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filtrar por cliente"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="">Todos os clientes</option>
            {clientsQuery.data?.data.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(event) => setOverdueOnly(event.target.checked)}
              className="rounded border-input"
            />
            Somente atrasadas
          </label>
        </div>
      </div>

      {approvalsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando aprovações...</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 text-base font-medium">Nenhuma solicitação encontrada</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Envie conteúdos para aprovação a partir do Calendário Editorial ou Detalhes do Conteúdo.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isOverdue =
              item.status === ApprovalRequestStatus.PENDING &&
              ((item.dueAt && new Date(item.dueAt) < new Date()) ||
                (item.content.scheduledAt && new Date(item.content.scheduledAt) < new Date()));
            const latestDecision = item.decisions[0];

            return (
              <Card key={item.id} className="transition-shadow hover:shadow-sm">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/app/contents/${item.content.id}`}
                        className="font-semibold hover:text-primary"
                      >
                        {item.content.title}
                      </Link>
                      <Badge variant="outline">v{item.contentVersion.versionNumber}</Badge>
                      {isOverdue && (
                        <Badge variant="destructive" className="gap-1">
                          <AlertTriangle className="h-3 w-3" /> Atrasada
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.content.client.name} • {PLATFORM_LABELS[item.content.platform]} •{' '}
                      {CONTENT_TYPE_LABELS[item.content.type]} • Enviado por{' '}
                      {item.requestedBy.fullName}
                    </p>
                    {latestDecision?.feedback && (
                      <p className="rounded bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">
                        <strong>{latestDecision.approverName}:</strong> {latestDecision.feedback}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {item.dueAt && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        Prazo: {new Date(item.dueAt).toLocaleDateString('pt-BR')}
                      </span>
                    )}
                    <Badge className={APPROVAL_STATUS_CLASSES[item.content.approvalStatus]}>
                      {APPROVAL_STATUS_LABELS[item.content.approvalStatus]}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
