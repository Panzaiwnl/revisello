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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EQ';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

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
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-1.5 border-b border-border pb-6">
        <p className="editorial-eyebrow">Administração</p>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
          Equipe
        </h1>
        <p className="text-sm text-muted-foreground">
          Membros, papéis de acesso e convites de{' '}
          <span className="font-medium text-foreground">{activeOrganization?.name}</span>.
        </p>
      </header>

      {feedbackError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {feedbackError}
        </div>
      )}

      {canManageTeam && (
        <section className="space-y-4 rounded-lg border border-border bg-card p-6">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <UserPlus className="h-4 w-4 text-primary" />
            <h2 className="font-display text-base font-semibold text-foreground">
              Convidar membro
            </h2>
          </div>

          <form
            onSubmit={handleSubmit((values) => createInviteMutation.mutate(values))}
            className="grid gap-4 sm:grid-cols-[1fr_190px_auto] sm:items-end"
            noValidate
          >
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">E-mail do profissional</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="nome@estudio.com.br"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Papel</Label>
              <select
                id="invite-role"
                className="flex h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
                {...register('role')}
              >
                {Object.values(MemberRole)
                  .filter(
                    (role) =>
                      role !== MemberRole.OWNER || activeOrganization?.role === MemberRole.OWNER,
                  )
                  .map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
              </select>
            </div>

            <Button type="submit" className="h-10" disabled={createInviteMutation.isPending}>
              {createInviteMutation.isPending ? 'Gerando...' : 'Gerar convite'}
            </Button>
          </form>

          {generatedInviteUrl && (
            <div className="flex flex-col gap-3 rounded-md border border-primary/30 bg-primary/[0.05] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  Link de convite gerado (exibido uma única vez):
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
        </section>
      )}

      {/* Membros ativos */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-2.5">
          <h2 className="font-display text-base font-semibold text-foreground">Membros ativos</h2>
          <span className="text-xs text-muted-foreground tabular-figures">
            {membersQuery.data?.length ?? 0} membro(s)
          </span>
        </div>

        {membersQuery.isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border bg-card">
            {membersQuery.data?.map((member) => {
              const isSelf = member.profile.id === profile?.id;
              return (
                <div
                  key={member.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-subtle font-display text-xs font-semibold text-foreground">
                      {getInitials(member.profile.fullName)}
                    </span>
                    <div>
                      <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <span>{member.profile.fullName}</span>
                        {isSelf && <Badge variant="secondary">Você</Badge>}
                      </p>
                      <p className="text-xs text-muted-foreground">{member.profile.email}</p>
                    </div>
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
                        className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground"
                      >
                        {Object.values(MemberRole).map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge variant="outline">{ROLE_LABELS[member.role]}</Badge>
                    )}

                    {canManageTeam && !isSelf && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Remover ${member.profile.fullName}`}
                        onClick={() => removeMemberMutation.mutate(member.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {canManageTeam && (
        <section className="space-y-3">
          <div className="border-b border-border pb-2.5">
            <h2 className="font-display text-base font-semibold text-foreground">
              Convites enviados
            </h2>
          </div>

          {invitationsQuery.isLoading ? (
            <Skeleton className="h-14 w-full" />
          ) : !invitationsQuery.data?.length ? (
            <p className="py-3 text-sm text-muted-foreground">Nenhum convite pendente.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-card">
              {invitationsQuery.data.map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-foreground">{invite.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {ROLE_LABELS[invite.role]} · {invite.status}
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
        </section>
      )}
    </div>
  );
}
