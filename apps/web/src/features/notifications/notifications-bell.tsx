import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { Button } from '@/components/ui/button';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationsResponse {
  data: NotificationItem[];
  unreadCount: number;
}

export function NotificationsBell() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useOrganization();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const orgId = activeOrganization?.id;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const query = useQuery({
    queryKey: ['org', orgId, 'notifications'],
    enabled: Boolean(accessToken && orgId),
    refetchInterval: 30000,
    queryFn: () =>
      apiRequest<NotificationsResponse>('/notifications', {
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notifications/${id}/read`, {
        method: 'PATCH',
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiRequest('/notifications/read-all', {
        method: 'POST',
        accessToken: accessToken!,
        organizationId: orgId!,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'notifications'] });
    },
  });

  const unreadCount = query.data?.unreadCount ?? 0;
  const items = query.data?.data ?? [];

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.readAt) {
      markReadMutation.mutate(item.id);
    }
    setOpen(false);
    if (item.entityType === 'CONTENT' && item.entityId) {
      navigate(`/app/contents/${item.entityId}`);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Abrir central de notificações"
        aria-expanded={open}
        className="relative h-9 w-9 text-foreground/80 hover:text-foreground"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-figures">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-lg border border-border bg-card shadow-editorial-md">
          <div className="flex items-center justify-between border-b border-border bg-surface-subtle px-4 py-2.5">
            <span className="editorial-eyebrow text-foreground">Notificações</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Marcar lidas
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-muted-foreground">
                Nenhuma notificação por enquanto.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={cn(
                    'block w-full px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-subtle',
                    !item.readAt && 'bg-primary/[0.04]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{item.title}</p>
                    {!item.readAt && (
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted-foreground tabular-figures">
                    {new Date(item.createdAt).toLocaleString('pt-BR')}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
