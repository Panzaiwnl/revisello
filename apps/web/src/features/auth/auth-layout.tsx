import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '@/app/theme-provider';
import editorialStudioImg from '@/assets/editorial-studio-auth.jpg';
import { Wordmark } from '@/components/brand/wordmark';
import { Button } from '@/components/ui/button';

interface AuthLayoutProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({
  eyebrow = 'Estúdio Editorial',
  title,
  subtitle,
  children,
}: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      {/* Painel Visual Editorial */}
      <aside className="relative hidden overflow-hidden border-r border-border bg-[#242420] lg:flex lg:flex-col lg:justify-between">
        <img
          src={editorialStudioImg}
          alt="Mesa de direção de arte com revista editorial, cerâmica terracota, folhas de contato fotográfico e paleta de cores"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Scrim sutil apenas para legibilidade tipográfica nas extremidades */}
        <div
          className="absolute inset-0 bg-[#1B1A17]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between p-10">
          <Wordmark size="lg" className="text-[#F2EFE8]" />
          <span className="border border-[#F2EFE8]/30 bg-[#1B1A17]/40 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#F2EFE8]">
            Estúdio Digital
          </span>
        </div>

        <div className="relative z-10 space-y-6 p-10">
          <div className="max-w-md space-y-3 bg-[#1B1A17]/75 p-6 text-[#F2EFE8] backdrop-blur-[2px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D9CCB7]">
              Direção criativa &amp; aprovação
            </p>
            <p className="font-display text-2xl font-semibold leading-[1.18] tracking-[-0.025em]">
              O espaço onde planejamento, direção visual e aprovação de clientes trabalham no mesmo
              ritmo.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#F2EFE8]/15 pt-4 text-xs text-[#D9CCB7]">
              <span>Calendário visual</span>
              <span aria-hidden="true">·</span>
              <span>Revisão versionada</span>
              <span aria-hidden="true">·</span>
              <span>Portal do cliente</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Área de Autenticação */}
      <div className="flex flex-col justify-between bg-background px-6 py-6 sm:px-12 lg:px-16">
        <header className="flex items-center justify-between">
          <div className="lg:hidden">
            <Wordmark size="md" />
          </div>
          <span className="hidden text-xs text-muted-foreground lg:inline">
            Plataforma criativa para agências e estúdios
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Alternar tema claro e escuro"
            className="text-muted-foreground hover:text-foreground"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>
        </header>

        <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <div className="space-y-8">
            <div className="space-y-2.5">
              <p className="editorial-eyebrow text-primary">{eyebrow}</p>
              <h1 className="font-display text-3xl font-semibold leading-[1.1] tracking-[-0.03em] text-foreground sm:text-[2.125rem]">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
            </div>

            {children}
          </div>
        </main>

        <footer className="flex items-center justify-between border-t border-border/70 pt-5 text-xs text-muted-foreground">
          <span>revisello.</span>
          <nav aria-label="Páginas legais" className="flex gap-4">
            <Link to="/privacy" className="transition-colors hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/data-deletion" className="transition-colors hover:text-foreground">
              Exclusão de dados
            </Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
