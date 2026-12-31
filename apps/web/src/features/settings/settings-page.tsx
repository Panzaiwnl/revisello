import { hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface CurrentOrgResponse {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
}

interface ActivityLogItem {
  id: string;
  action: string;
  entityType: string;
  actorName: string;
  createdAt: string;
}

export function SettingsPage() {
  const { accessToken, refreshMe } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  const orgId = activeOrganization?.id;
  const canEdit = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.ADMIN)
    : false;

  const orgQuery = useQuery({
    queryKey: ['org', orgId, 'current'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      apiRequest<CurrentOrgResponse>('/organizations/current', {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  const logsQuery = useQuery({
    queryKey: ['org', orgId, 'activity-logs'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      apiRequest<ActivityLogItem[]>('/activity-logs', {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  useEffect(() => {
    if (!orgQuery.data) return;
    setName(orgQuery.data.name);
    setLogoUrl(orgQuery.data.logoUrl ?? '');
  }, [orgQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/organizations/current', {
        method: 'PATCH',
        accessToken: accessToken!,
        organizationId: orgId!,
        body: JSON.stringify({
          name: name.trim(),
          ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}),
        }),
      }),
    onSuccess: async () => {
      setFeedback({ type: 'success', text: 'Configurações da organização atualizadas.' });
      await refreshMe();
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'current'] });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof Error ? error.message : 'Erro ao atualizar configurações.',
      });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-1.5 border-b border-border pb-6">
        <p className="editorial-eyebrow">Administração</p>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
          Configurações
        </h1>
        <p className="text-sm text-muted-foreground">
          Identidade do estúdio e trilha de auditoria da organização.
        </p>
      </header>

      {feedback && (
        <div
          role="alert"
          className={cn(
            'rounded-md border px-4 py-3 text-sm',
            feedback.type === 'error'
              ? 'border-destructive/35 bg-destructive/10 text-destructive'
              : 'border-success/35 bg-success/10 text-success',
          )}
        >
          {feedback.text}
        </div>
      )}

      <section className="space-y-5 rounded-lg border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h2 className="font-display text-base font-semibold text-foreground">
            Dados da organização
          </h2>
          <span className="font-mono text-xs text-muted-foreground">
            {orgQuery.data?.slug ?? '—'}
          </span>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="org-name">Nome da organização</Label>
            <Input
              id="org-name"
              value={name}
              disabled={!canEdit}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="org-logo">URL da logo (opcional)</Label>
            <Input
              id="org-logo"
              value={logoUrl}
              disabled={!canEdit}
              placeholder="https://..."
              onChange={(event) => setLogoUrl(event.target.value)}
            />
          </div>

          {canEdit && (
            <div className="pt-1">
              <Button type="submit" disabled={saveMutation.isPending}>
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Salvando...' : 'Salvar configurações'}
              </Button>
            </div>
          )}
        </form>
      </section>

      <section className="space-y-3">
        <div className="border-b border-border pb-2.5">
          <h2 className="font-display text-base font-semibold text-foreground">
            Trilha de auditoria
          </h2>
          <p className="text-xs text-muted-foreground">
            Últimas 50 ações registradas nesta organização.
          </p>
        </div>

        {logsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : !logsQuery.data?.length ? (
          <p className="py-4 text-sm text-muted-foreground">Nenhum evento registrado ainda.</p>
        ) : (
          <div className="max-h-96 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card text-xs">
            {logsQuery.data.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-foreground">{log.actorName}</span>{' '}
                  <span className="text-muted-foreground">·</span>{' '}
                  <span className="font-mono text-muted-foreground">{log.action}</span>{' '}
                  <span className="text-muted-foreground">({log.entityType})</span>
                </div>
                <span className="shrink-0 text-muted-foreground tabular-figures">
                  {new Date(log.createdAt).toLocaleString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
