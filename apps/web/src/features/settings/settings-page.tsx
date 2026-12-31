import { hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/api-client';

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
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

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
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie os dados da sua organização e consulte o log de auditoria.
        </p>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados da Organização</CardTitle>
          <CardDescription>Slug atual: {orgQuery.data?.slug ?? '—'}</CardDescription>
        </CardHeader>
        <CardContent>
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
              <Button type="submit" disabled={saveMutation.isPending}>
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Salvando...' : 'Salvar configurações'}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Trilha de Auditoria</CardTitle>
          <CardDescription>Últimas 50 ações registradas nesta organização.</CardDescription>
        </CardHeader>
        <CardContent>
          {!logsQuery.data?.length ? (
            <p className="text-sm text-muted-foreground">Nenhum evento registrado ainda.</p>
          ) : (
            <div className="max-h-80 divide-y overflow-y-auto text-xs">
              {logsQuery.data.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-semibold">{log.actorName}</span> •{' '}
                    <span className="font-mono text-muted-foreground">{log.action}</span> (
                    {log.entityType})
                  </div>
                  <span className="shrink-0 text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
