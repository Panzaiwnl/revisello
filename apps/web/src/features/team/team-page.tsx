import { zodResolver } from '@hookform/resolvers/zod';
import { hasMinimumRole, MemberRole } from '@revisello/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/api-client';

interface MemberItem {
  id: string;
  role: MemberRole;
  joinedAt: string;
  profile: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
}

interface InvitationItem {
  id: string;
  email: string;
  role: MemberRole;
  status: string;
  expiresAt: string;
  createdAt: string;
}

const ROLE_LABELS: Record<MemberRole, string> = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  MANAGER: 'Gestor',
  CREATOR: 'Criador',
  VIEWER: 'Visualizador',
};

const inviteSchema = z.object({
  email: z.string().email('Informe um e-mail válido.'),
  role: z.enum(['OWNER', 'ADMIN', 'MANAGER', 'CREATOR', 'VIEWER']),
});

type InviteFormValues = z.infer<typeof inviteSchema>;

export function TeamPage() {
  const { accessToken, profile } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const orgId = activeOrganization?.id;
  const canManageTeam = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.ADMIN)
    : false;

  const membersQuery = useQuery({
    queryKey: ['org', orgId, 'members'],
    enabled: Boolean(accessToken && orgId),
    queryFn: () =>
      apiRequest<MemberItem[]>('/organizations/current/members', {
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
      }),
  });

  const invitationsQuery = useQuery({
    queryKey: ['org', orgId, 'invitations'],
    enabled: Boolean(accessToken && orgId && canManageTeam),
    queryFn: () =>
      apiRequest<InvitationItem[]>('/organizations/current/invitations', {
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
      }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteFormValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      role: MemberRole.CREATOR,
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: (values: InviteFormValues) =>
      apiRequest<{ inviteToken: string }>('/organizations/current/invitations', {
        method: 'POST',
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
        body: JSON.stringify(values),
      }),
    onSuccess: (data) => {
      setFeedbackError(null);
      setGeneratedInviteUrl(`${window.location.origin}/invite/${data.inviteToken}`);
      reset({ email: '', role: MemberRole.CREATOR });
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'invitations'] });
    },
    onError: (error) => {
      setFeedbackError(error instanceof Error ? error.message : 'Erro ao enviar convite.');
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: MemberRole }) =>
      apiRequest(`/organizations/current/members/${memberId}`, {
        method: 'PATCH',
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'members'] });
    },
    onError: (error) => {
      setFeedbackError(error instanceof Error ? error.message : 'Erro ao alterar papel.');
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      apiRequest(`/organizations/current/members/${memberId}`, {
        method: 'DELETE',
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
      }),
    onSuccess: () => {
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'members'] });
    },
    onError: (error) => {
      setFeedbackError(error instanceof Error ? error.message : 'Erro ao remover membro.');
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiRequest(`/organizations/current/invitations/${invitationId}`, {
        method: 'DELETE',
        accessToken: accessToken ?? undefined,
        organizationId: orgId,
      }),
    onSuccess: () => {
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'invitations'] });
    },
    onError: (error) => {
      setFeedbackError(error instanceof Error ? error.message : 'Erro ao revogar convite.');
    },
  });

  const handleCopyInvite = async () => {
    if (!generatedInviteUrl) return;
    await navigator.clipboard.writeText(generatedInviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Equipe</h1>
        <p className="text-sm text-muted-foreground">
          Gerencie membros, papéis de acesso e convites de{' '}
          <span className="font-medium text-foreground">{activeOrganization?.name}</span>.
        </p>
      </div>

      {feedbackError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {feedbackError}
        </div>
      )}

      {canManageTeam && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-primary" />
              Convidar novo membro
            </CardTitle>
            <CardDescription>
              Gere um link de convite seguro e compartilhe com o profissional da sua equipe.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleSubmit((values) => createInviteMutation.mutate(values))}
              className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end"
              noValidate
            >
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">E-mail do profissional</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="socialmedia@agencia.com.br"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Papel</Label>
                <select
                  id="invite-role"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...register('role')}
                >
                  {Object.values(MemberRole)
                    .filter((role) => role !== MemberRole.OWNER || activeOrganization?.role === MemberRole.OWNER)
                    .map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                </select>
              </div>

              <Button type="submit" disabled={createInviteMutation.isPending}>
                {createInviteMutation.isPending ? 'Gerando...' : 'Gerar convite'}
              </Button>
            </form>

            {generatedInviteUrl && (
              <div className="flex flex-col gap-2 rounded-md border border-primary/30 bg-accent p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-accent-foreground">
                    Link de convite gerado (exibido apenas uma vez):
                  </p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {generatedInviteUrl}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void handleCopyInvite()}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copiado' : 'Copiar link'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Membros ativos</CardTitle>
          <CardDescription>
            {membersQuery.data?.length ?? 0} membro(s) com acesso a esta organização.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {membersQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando membros...</p>
          ) : (
            <div className="divide-y">
              {membersQuery.data?.map((member) => {
                const isSelf = member.profile.id === profile?.id;
                return (
                  <div
                    key={member.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {member.profile.fullName}{' '}
                        {isSelf && <Badge variant="secondary">Você</Badge>}
                      </p>
                      <p className="text-xs text-muted-foreground">{member.profile.email}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {canManageTeam ? (
                        <select
                          aria-label={`Papel de ${member.profile.fullName}`}
                          value={member.role}
                          onChange={(event) =>
                            updateRoleMutation.mutate({
                              memberId: member.id,
                              role: event.target.value as MemberRole,
                            })
                          }
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        >
                          {Object.values(MemberRole).map((role) => (
                            <option key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Badge>{ROLE_LABELS[member.role]}</Badge>
                      )}

                      {canManageTeam && !isSelf && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover ${member.profile.fullName}`}
                          onClick={() => removeMemberMutation.mutate(member.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {canManageTeam && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Convites enviados</CardTitle>
          </CardHeader>
          <CardContent>
            {invitationsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando convites...</p>
            ) : !invitationsQuery.data?.length ? (
              <p className="text-sm text-muted-foreground">Nenhum convite enviado ainda.</p>
            ) : (
              <div className="divide-y">
                {invitationsQuery.data.map((invite) => (
                  <div
                    key={invite.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{invite.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {ROLE_LABELS[invite.role]} • Status: {invite.status}
                      </p>
                    </div>
                    {invite.status === 'PENDING' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => revokeInviteMutation.mutate(invite.id)}
                      >
                        Revogar
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
