import { useQuery } from '@tanstack/react-query';
import { Check, CreditCard } from 'lucide-react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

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

function UsageBar({
  label,
  current,
  max,
  formatValue,
}: {
  label: string;
  current: number;
  max: number;
  formatValue?: (v: number) => string;
}) {
  const pct = Math.min(100, Math.round((current / Math.max(1, max)) * 100));
  const fmt = formatValue ?? ((v: number) => String(v));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground tabular-figures">
          {fmt(current)} / {fmt(max)} ({pct}%)
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-200',
            pct >= 90 ? 'bg-destructive' : 'bg-primary',
          )}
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
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="space-y-1.5 border-b border-border pb-6">
        <p className="editorial-eyebrow">Administração</p>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
          Assinatura e consumo
        </h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe o plano ativo e a utilização de recursos do estúdio.
        </p>
      </header>

      {subscriptionQuery.isLoading ? (
        <Skeleton className="h-36 w-full rounded-lg" />
      ) : sub ? (
        <section className="rounded-lg border border-border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                <span className="editorial-eyebrow">Plano ativo</span>
              </div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                {sub.plan.name}
              </h2>
              {sub.plan.description && (
                <p className="text-xs text-muted-foreground">{sub.plan.description}</p>
              )}
            </div>
            <Badge variant="success">{sub.status}</Badge>
          </div>

          <div className="mt-5 grid gap-6 sm:grid-cols-3">
            <UsageBar
              label="Clientes ativos"
              current={sub.usage.clients}
              max={sub.plan.maxClients}
            />
            <UsageBar
              label="Membros da equipe"
              current={sub.usage.members}
              max={sub.plan.maxMembers}
            />
            <UsageBar
              label="Armazenamento"
              current={sub.usage.storageUsedBytes}
              max={sub.plan.maxStorageBytes}
              formatValue={formatStorage}
            />
          </div>
        </section>
      ) : null}

      <section className="space-y-4">
        <p className="editorial-eyebrow">Planos disponíveis</p>
        <div className="grid gap-5 md:grid-cols-3">
          {plansQuery.data?.map((plan) => {
            const isCurrent = sub?.plan.code === plan.code;
            return (
              <article
                key={plan.id}
                className={cn(
                  'flex flex-col justify-between rounded-lg border bg-card p-6',
                  isCurrent ? 'border-primary ring-1 ring-primary' : 'border-border',
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-foreground">
                      {plan.name}
                    </h3>
                    {isCurrent && <Badge variant="default">Atual</Badge>}
                  </div>
                  <p className="font-display text-2xl font-bold text-foreground tabular-figures">
                    {formatPrice(plan.priceMonthlyCents)}
                  </p>
                  {plan.description && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {plan.description}
                    </p>
                  )}
                </div>

                <ul className="mt-6 space-y-2.5 border-t border-border pt-4 text-xs text-muted-foreground">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    Até {plan.maxClients} clientes ativos
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    Até {plan.maxMembers} membros na equipe
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    {formatStorage(plan.maxStorageBytes)} de armazenamento
                  </li>
                </ul>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
