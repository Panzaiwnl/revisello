import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Wordmark } from '@/components/brand/wordmark';
import { getPrivacyEmail, LEGAL_UPDATED_AT } from './legal-info';

export const LEGAL_LINK_CLASSES =
  'font-medium text-foreground underline decoration-primary/60 underline-offset-4 transition-colors hover:text-primary';

export function LegalLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} — Revisello`;
    return () => {
      document.title = previousTitle;
    };
  }, [title]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5 sm:px-6">
          <Link to="/login" aria-label="Ir para o Revisello">
            <Wordmark size="md" />
          </Link>
          <nav aria-label="Páginas legais" className="flex gap-4 text-xs text-muted-foreground">
            <Link to="/privacy" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/data-deletion" className="hover:text-foreground">
              Exclusão de dados
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 sm:px-6 sm:py-14">
        <div className="space-y-3 border-b border-border pb-8">
          <h1 className="font-display text-3xl font-semibold leading-[1.1] tracking-[-0.03em]">
            {title}
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">{intro}</p>
          <p className="text-xs text-muted-foreground">Última atualização: {LEGAL_UPDATED_AT}</p>
        </div>

        {!getPrivacyEmail() && (
          <p
            role="status"
            className="mt-6 rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground"
          >
            O e-mail para pedidos de privacidade será informado nesta página em breve.
          </p>
        )}

        <div className="max-w-[68ch] space-y-9 pt-8 text-sm leading-relaxed">{children}</div>
      </main>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold tracking-[-0.015em]">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-muted-foreground">{children}</ul>;
}

export function PrivacyContact() {
  const privacyEmail = getPrivacyEmail();
  if (!privacyEmail) return <span>o e-mail de privacidade do Revisello</span>;
  return (
    <a href={`mailto:${privacyEmail}`} className={LEGAL_LINK_CLASSES}>
      {privacyEmail}
    </a>
  );
}
