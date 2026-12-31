import { hasMinimumRole, MemberRole } from '@revisello/shared';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronsUpDown,
  CreditCard,
  FolderOpen,
  Grid3X3,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { useTheme } from '@/app/theme-provider';
import { Wordmark } from '@/components/brand/wordmark';
import { Button } from '@/components/ui/button';
import { NotificationsBell } from '@/features/notifications/notifications-bell';
import { cn } from '@/lib/utils';

const STUDIO_NAV = [
  { to: '/app/dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { to: '/app/clients', label: 'Clientes', icon: Briefcase },
  { to: '/app/calendar', label: 'Planejamento', icon: Calendar },
  { to: '/app/approvals', label: 'Aprovações', icon: CheckCircle2 },
  { to: '/app/feed-preview', label: 'Prévia do feed', icon: Grid3X3 },
  { to: '/app/library', label: 'Biblioteca', icon: FolderOpen },
] as const;

const ADMIN_NAV = [
  { to: '/app/team', label: 'Equipe', icon: Users },
  { to: '/app/billing', label: 'Assinatura', icon: CreditCard },
  { to: '/app/settings', label: 'Configurações', icon: Settings },
] as const;

const ROLE_LABELS: Record<MemberRole, string> = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  MANAGER: 'Gestor',
  CREATOR: 'Criativo',
  VIEWER: 'Visualizador',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RV';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function getCurrentSection(pathname: string): { group: string; title: string } {
  if (pathname.startsWith('/app/clients/')) return { group: 'Estúdio', title: 'Detalhes do cliente' };
  if (pathname.startsWith('/app/contents/')) return { group: 'Estúdio', title: 'Revisão de conteúdo' };

  const studioItem = STUDIO_NAV.find((item) => pathname.startsWith(item.to));
  if (studioItem) return { group: 'Estúdio', title: studioItem.label };

  const adminItem = ADMIN_NAV.find((item) => pathname.startsWith(item.to));
  if (adminItem) return { group: 'Administração', title: adminItem.label };

  return { group: 'Estúdio', title: 'Visão geral' };
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { profile, signOut } = useAuth();
  const { organizations, activeOrganization, selectOrganization } = useOrganization();
  const location = useLocation();
  const navigate = useNavigate();

  const canCreateContent = activeOrganization
    ? hasMinimumRole(activeOrganization.role, MemberRole.CREATOR)
    : false;

  const section = getCurrentSection(location.pathname);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Topo da marca */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-border px-4',
          isCompact ? 'justify-center px-2' : 'justify-between',
        )}
      >
        <Link
          to="/app/dashboard"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          <Wordmark compact={isCompact} size={isCompact ? 'md' : 'md'} />
        </Link>

        {!isCompact && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label="Recolher menu lateral"
            className="hidden h-8 w-8 text-muted-foreground lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar menu lateral"
          className="h-8 w-8 text-muted-foreground lg:hidden"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Seletor de organização integrado + CTA criar conteúdo */}
      <div className={cn('space-y-3 border-b border-border p-3', isCompact && 'px-2')}>
        {isCompact ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title={activeOrganization?.name ?? 'Expandir menu'}
            aria-label="Expandir menu lateral"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-border bg-card font-display text-xs font-semibold text-foreground transition-colors hover:border-foreground/25"
          >
            {activeOrganization ? getInitials(activeOrganization.name) : <PanelLeftOpen className="h-4 w-4" />}
          </button>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="editorial-eyebrow">Estúdio ativo</span>
              <Link
                to="/onboarding"
                className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                + Novo
              </Link>
            </div>
            <div className="relative flex items-center rounded-md border border-border bg-card px-2.5 py-2 transition-colors hover:border-foreground/25">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-secondary font-display text-[10px] font-bold text-secondary-foreground">
                {activeOrganization ? getInitials(activeOrganization.name) : '—'}
              </span>
              {organizations.length > 0 ? (
                <>
                  <select
                    aria-label="Selecionar organização"
                    value={activeOrganization?.id ?? ''}
                    onChange={(event) => selectOrganization(event.target.value)}
                    className="w-full appearance-none bg-transparent pl-2.5 pr-6 text-xs font-semibold text-foreground focus:outline-none"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                  <ChevronsUpDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" />
                </>
              ) : (
                <span className="pl-2 text-xs text-muted-foreground">Sem organização</span>
              )}
            </div>
          </div>
        )}

        {canCreateContent && (
          <Link to="/app/calendar?new=content" className="block">
            <Button
              className={cn('w-full', isCompact && 'h-10 w-10 p-0 mx-auto')}
              size={isCompact ? 'icon' : 'default'}
              title="Criar conteúdo"
            >
              <Plus className="h-4 w-4 shrink-0" />
              {!isCompact && <span>Criar conteúdo</span>}
            </Button>
          </Link>
        )}
      </div>

      {/* Navegação agrupada */}
      <nav
        className={cn('flex-1 space-y-6 overflow-y-auto px-3 py-4', isCompact && 'px-2')}
        aria-label="Navegação principal"
      >
        {/* Grupo Estúdio */}
        <div className="space-y-1">
          {!isCompact && <p className="editorial-eyebrow mb-2 px-2.5">Estúdio</p>}
          {STUDIO_NAV.map(({ to, label, icon: Icon }) => {
            const active =
              location.pathname === to ||
              location.pathname.startsWith(`${to}/`) ||
              (to === '/app/calendar' && location.pathname.startsWith('/app/contents/'));
            return (
              <Link
                key={to}
                to={to}
                title={isCompact ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-3 rounded-md px-2.5 py-2 text-[13.5px] transition-all duration-150 ease-editorial',
                  isCompact && 'justify-center px-0',
                  active
                    ? 'bg-card font-semibold text-foreground shadow-editorial-xs ring-1 ring-border'
                    : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                {!isCompact && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </div>

        {/* Grupo Administração */}
        <div className="space-y-1 border-t border-border pt-4">
          {!isCompact && <p className="editorial-eyebrow mb-2 px-2.5">Administração</p>}
          {ADMIN_NAV.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to || location.pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                title={isCompact ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-3 rounded-md px-2.5 py-2 text-[13.5px] transition-all duration-150 ease-editorial',
                  isCompact && 'justify-center px-0',
                  active
                    ? 'bg-card font-semibold text-foreground shadow-editorial-xs ring-1 ring-border'
                    : 'font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                {!isCompact && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Rodapé da sidebar: perfil, tema e saída */}
      <div className={cn('shrink-0 border-t border-border p-3', isCompact && 'px-2')}>
        {isCompact ? (
          <div className="flex flex-col items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(false)}
              aria-label="Expandir menu lateral"
              className="hidden h-8 w-8 text-muted-foreground lg:inline-flex"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Alternar tema claro e escuro"
              className="h-8 w-8 text-muted-foreground"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void handleSignOut()}
              aria-label="Sair da conta"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card font-display text-xs font-semibold text-foreground">
                {profile?.fullName ? getInitials(profile.fullName) : 'U'}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">
                  {profile?.fullName ?? 'Equipe'}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {activeOrganization ? ROLE_LABELS[activeOrganization.role] : 'Membro'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label="Alternar tema claro e escuro"
                className="h-8 w-8 text-muted-foreground"
              >
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void handleSignOut()}
                aria-label="Sair da conta"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar Desktop */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 border-r border-border bg-surface-subtle transition-[width] duration-200 ease-editorial lg:block',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-foreground/30 transition-opacity duration-200"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface-subtle shadow-editorial-md">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Área principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-background/95 px-5 backdrop-blur-sm sm:px-8 lg:px-10">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu de navegação"
              className="-ml-2 h-9 w-9 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <div className="flex items-center gap-2 text-xs">
              <span className="editorial-eyebrow hidden sm:inline">{section.group}</span>
              <span className="hidden text-border sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display text-sm font-semibold text-foreground">
                {section.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeOrganization && (
              <span className="hidden rounded-sm border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground md:inline-flex">
                {activeOrganization.name}
              </span>
            )}
            <NotificationsBell />
          </div>
        </header>

        <main className="flex-1 px-5 py-6 sm:px-8 sm:py-8 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
