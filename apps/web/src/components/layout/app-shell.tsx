import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FolderOpen,
  Grid3X3,
  LayoutDashboard,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-provider';
import { useOrganization } from '@/app/organization-provider';
import { useTheme } from '@/app/theme-provider';
import { Button } from '@/components/ui/button';
import { NotificationsBell } from '@/features/notifications/notifications-bell';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/clients', label: 'Clientes', icon: Briefcase },
  { to: '/app/calendar', label: 'Calendário', icon: Calendar },
  { to: '/app/approvals', label: 'Aprovações', icon: CheckCircle2 },
  { to: '/app/feed-preview', label: 'Prévia do Feed', icon: Grid3X3 },
  { to: '/app/library', label: 'Biblioteca', icon: FolderOpen },
  { to: '/app/team', label: 'Equipe', icon: Users },
  { to: '/app/billing', label: 'Planos', icon: CreditCard },
  { to: '/app/settings', label: 'Configurações', icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { profile, signOut } = useAuth();
  const { organizations, activeOrganization, selectOrganization } = useOrganization();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          'flex flex-col border-r bg-card transition-all duration-200',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-3">
          {!collapsed && (
            <span className="text-base font-semibold tracking-tight text-primary">Revisello</span>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        <nav className="flex-1 space-y-1 p-2" aria-label="Navegação principal">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  'flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b bg-card px-6">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            {organizations.length > 0 ? (
              <select
                aria-label="Selecionar organização"
                value={activeOrganization?.id ?? ''}
                onChange={(event) => selectOrganization(event.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm text-muted-foreground">Sem organização ativa</span>
            )}
            <Link to="/onboarding">
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Nova
              </Button>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            {profile && (
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {profile.fullName}
              </span>
            )}
            <NotificationsBell />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Alternar tema claro e escuro"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void handleSignOut()}
              aria-label="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
