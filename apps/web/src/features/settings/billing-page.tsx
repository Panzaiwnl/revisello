import { useQuery } from '@tanstack/react-query';
import { Check, CreditCard } from 'lucide-react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

interface PlanRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthlyCents: number;
  maxClients: number;
  maxMembers: number;
  maxStorageBytes: number;
}

interface SubscriptionResponse {
  id: string;
  status: string;
  plan: PlanRecord;
  usage: {
    clients: number;
    members: number;
    storageUsedBytes: number;
  };
}

function formatStorage(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(0)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

function formatPrice(cents: number): string {
  if (cents === 0) return 'Grátis';
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + '/mês';
}

function UsageBar({ label, current, max, formatValue }: { label: string; current: number; max: number; formatValue?: (v: number) => string }) {
  const pct = Math.min(100, Math.round((current / Math.max(1, max)) * 100));
  const fmt = formatValue ?? ((v: number) => String(v));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {fmt(current)} / {fmt(max)} ({pct}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-destructive' : 'bg-primary'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function BillingPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const orgId = activeOrganization?.id;

  const subscriptionQuery = useQuery({
    queryKey: ['org', orgId, 'subscription'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      apiRequest<SubscriptionResponse | null>('/subscription', {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  const plansQuery = useQuery({
    queryKey: ['plans'],
    enabled: Boolean(accessToken),
    queryFn: () => apiRequest<PlanRecord[]>('/plans', { accessToken: accessToken! }),
  });

  const sub = subscriptionQuery.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Planos e Assinatura</h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe o consumo do seu plano atual. Os limites são validados automaticamente no
          backend.
        </p>
      </div>

      {sub && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4 text-primary" />
                Plano Atual: {sub.plan.name}
              </CardTitle>
              <CardDescription>{sub.plan.description}</CardDescription>
            </div>
            <Badge>{sub.status}</Badge>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <UsageBar label="Clientes ativos" current={sub.usage.clients} max={sub.plan.maxClients} />
            <UsageBar label="Membros da equipe" current={sub.usage.members} max={sub.plan.maxMembers} />
            <UsageBar
              label="Armazenamento"
              current={sub.usage.storageUsedBytes}
              max={sub.plan.maxStorageBytes}
              formatValue={formatStorage}
            />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {plansQuery.data?.map((plan) => {
          const isCurrent = sub?.plan.code === plan.code;
          return (
            <Card key={plan.id} className={isCurrent ? 'border-primary ring-1 ring-primary' : ''}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  {isCurrent && <Badge>Atual</Badge>}
                </div>
                <p className="text-2xl font-bold">{formatPrice(plan.priceMonthlyCents)}</p>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-muted-foreground">
                <p className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-primary" /> Até {plan.maxClients} clientes ativos
                </p>
                <p className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-primary" /> Até {plan.maxMembers} membros na equipe
                </p>
                <p className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 text-primary" /> {formatStorage(plan.maxStorageBytes)} de armazenamento
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
