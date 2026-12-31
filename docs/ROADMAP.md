# Roadmap de Desenvolvimento — Revisello

> Metodologia: **Spec-Driven Development** com entregas incrementais verificáveis (lint, testes e build ao final de cada fase).

---

## Fase 0 — Especificação (Concluída)
- [x] Análise de requisitos e referências de mercado.
- [x] Criação de `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/SECURITY.md`, `docs/ROADMAP.md` e `AGENTS.md`.
- [x] Alinhamento inicial e confirmação do nome do produto (**Revisello**).

---

## Fase 1 — Fundação (Concluída)
**Objetivo:** Monorepo funcional com backend, frontend, pacote compartilhado, Prisma, lint e testes rodando localmente.
- [x] Configurar `pnpm-workspace.yaml`, `package.json` raiz, `.env.example`, `.gitignore`, ESLint e Prettier.
- [x] Inicializar `packages/shared` (TypeScript strict, enums, constantes, máquina de estados).
- [x] Inicializar `apps/api` (NestJS, TypeScript strict, Config Zod, Swagger `/api/docs`, Helmet, CORS, Throttler, ExceptionFilter, `/api/v1/health`).
- [x] Configurar Prisma ORM em `apps/api/prisma/schema.prisma` com as 17 entidades + `seed.ts` de planos + documentação SQL de setup do Supabase (`docs/supabase/setup.sql`).
- [x] Inicializar `apps/web` (React, Vite, TypeScript strict, Tailwind CSS, shadcn/ui, React Router, TanStack Query, tema claro/escuro, layout base com Sidebar recolhível e Header).
- [x] Configurar Jest (`apps/api`) e Vitest (`apps/web`).
- **Critério de conclusão:** `lint`, `typecheck`, `test` e `build` passando sem erros.

---

## Fase 2 — Identidade e Organizações (Concluída)
**Objetivo:** Autenticação Supabase Auth integrada ao NestJS, multi-tenancy completo, gestão de equipe e RBAC.
- [x] Backend: `SupabaseAuthGuard`, `OrganizationContextGuard`, `RolesGuard`, módulo `auth` (`GET/PATCH /auth/me`), módulo `organizations` (CRUD, membros, convites com `tokenHash`).
- [x] Backend: módulo `plans` com seed de planos e verificação de `maxMembers`.
- [x] Frontend: telas de Login, Cadastro, Recuperação de Senha, Onboarding (criar organização / aceitar convite), Seletor de Organização e página de Equipe.
- [x] Testes: unitários de guards/RBAC e integração de isolamento multi-tenant.

---

## Fase 3 — Clientes (Concluída)
**Objetivo:** Gestão completa de clientes com área dedicada e limite de plano.
- [x] Backend: módulo `clients` (CRUD, arquivamento/restauração, contadores, validação de `maxClients`, registro em `ActivityLog`).
- [x] Frontend: listagem de clientes com busca/filtros, modal/formulário de cadastro/edição (redes sociais, identidade visual), página de Detalhes do Cliente com abas.
- [x] Testes: CRUD de clientes, limite do plano e isolamento cross-tenant.

---

## Fase 4 — Conteúdos, Planejamentos e Mídia (Concluída)
**Objetivo:** Operação criativa completa com calendário editorial, upload direto no Supabase Storage e versionamento.
- [x] Backend: módulos `content-plans`, `contents` (com `ContentVersion` e máquina de estados) e `media` (URLs assinadas de upload/leitura no Supabase Storage, validação MIME/tamanho/cota, ordenação de carrossel, exclusão segura).
- [x] Frontend: Calendário Editorial (visões Mensal, Semanal e Lista com filtros completos), página de Conteúdos, Detalhes do Conteúdo com upload múltiplo, ordenação de mídias e criação de novas versões + Biblioteca de Arquivos.
- [x] Testes: máquina de estados, criação de versões, validação de upload e isolamento cross-tenant.

---

## Fase 5 — Aprovações e Portal do Cliente (Concluída)
**Objetivo:** Fluxo completo de envio para aprovação, links seguros, portal externo mobile-first e comentários.
- [x] Backend: módulos `approvals`, `share-links` (hash SHA-256, expiração, revogação), `comments` (internos vs externos) e `portal` (`/public/portal/:token/*`).
- [x] Frontend: Central de Aprovações, painel de geração/revogação de links externos, thread de comentários internos/externos, histórico de versões/decisões e **Portal Externo de Aprovação** (`/p/:token`) mobile-first (imagem, carrossel, vídeo, legenda, aprovar/solicitar ajustes).
- [x] Testes: segurança de links (expirado, revogado, escopo inválido, vazamento de comentário interno), aprovação por versão e detecção de versão desatualizada.

---

## Fase 6 — Gestão Operacional (Concluída)
**Objetivo:** Visibilidade executiva, prévia de feed, biblioteca, notificações e controle de planos.
- [x] Backend: módulos `dashboard`, `feed-preview`, `notifications` (listagem, contador de não lidas e leitura), `activity-logs` e `subscription`.
- [x] Frontend: Dashboard operacional com filtros por período/cliente, Prévia do Feed (grid Instagram 3xN com visualização individual), Biblioteca de Arquivos, Central de Notificações no Header, Configurações e página de Planos/Assinatura.
- [x] Testes: agregações reais do dashboard, isolamento de notificações e verificação de limites.

---

## Fase 7 — Validação e Preparação para Produção (Concluída)
**Objetivo:** Garantir qualidade ponta a ponta, segurança e prontidão para deploy.
- [x] Teste de aceitação E2E cobrindo integralmente o fluxo de 12 passos do MVP + configuração Playwright (`apps/web/playwright.config.ts` e `apps/web/e2e/smoke.spec.ts`).
- [x] Revisão de segurança (checklist multi-tenant, headers, rate limit, sanitização, RLS Supabase em `docs/PRODUCTION_CHECKLIST.md`).
- [x] Revisão de performance (code-splitting com `React.lazy` no frontend, limpeza de warnings do Jest, índices compostos com `organizationId`).
- [x] Documentação final de operação (`README.md`, `.env.example`, `docs/PRODUCTION_CHECKLIST.md`).

---

## Fase 8 — Especificação e Modelagem de Integrações Sociais (v2)
**Objetivo:** Documentar APIs oficiais, requisitos de aprovação/segurança e modelar entidades de contas sociais e publicações.
- [ ] Criar `docs/SOCIAL_INTEGRATIONS.md` com permissões OAuth, limites, requisitos de App Review e setup Meta/LinkedIn.
- [ ] Estender `packages/shared` com enums (`SocialProvider`, `SocialAccountStatus`, `SocialAccountType`, `SocialPublicationStatus`, `PublicationAttemptStatus`) e regras de validação por plataforma.
- [ ] Adicionar entidades `OAuthState`, `SocialAccount`, `SocialCredential`, `Publication` e `PublicationAttempt` em `apps/api/prisma/schema.prisma` + RLS em `docs/supabase/setup.sql`.

---

## Fase 9 — Fundação OAuth 2.0 e Arquitetura de Provedores (v2)
**Objetivo:** Criar módulo `social-integrations` com Adapter/Strategy Pattern, criptografia AES-256-GCM e callbacks seguros.
- [ ] Implementar `TokenCryptoService` (AES-256-GCM) e `OAuthStateService` (state hash + PKCE + uso único).
- [ ] Implementar interface `SocialProviderAdapter`, `SocialProviderRegistry` e `SocialAccountsService` (multi-tenant + RBAC).
- [ ] Implementar controllers de autorização OAuth, callback seguro, seleção de contas, reconexão e desconexão.

---

## Fase 10 — Provedores Oficiais: Instagram, Facebook e LinkedIn (v2)
**Objetivo:** Implementar os adapters oficiais respeitando validações de mídia e URLs assinadas do Supabase Storage.
- [ ] `InstagramProvider` (contas Business/Creator, imagem, carrossel, Reels, Stories, polling de container e consulta de limite).
- [ ] `FacebookProvider` (Páginas, Page Access Token, texto, imagem, múltiplas imagens e vídeo).
- [ ] `LinkedInProvider` (perfis pessoais e páginas empresariais, texto, imagem, vídeo e documentos).

---

## Fase 11 — Motor de Publicação e Agendamento Confiável (v2)
**Objetivo:** Publicação imediata e agendada vinculada estritamente à versão aprovada, com lock atômico e retries no PostgreSQL.
- [ ] Implementar `PublishingService` (validação de versão aprovada, múltiplas contas independentes, cancelamento e histórico).
- [ ] Implementar `PublishingProcessorService` (`FOR UPDATE SKIP LOCKED`, backoff exponencial, rate limits, recuperação de locks e reconciliação).
- [ ] Implementar endpoint interno protegido por `PUBLISHING_CRON_SECRET` para Supabase Cron / Vercel Cron.

---

## Fase 12 — Interface, Calendário e Validação Final (v2)
**Objetivo:** Experiência completa no frontend e cobertura de testes de segurança, OAuth e publicação.
- [ ] Aba **Redes Sociais** nos detalhes do cliente (conectar, selecionar conta/página, status, reconectar, desconectar).
- [ ] Painel de publicação imediata, agendamento e histórico/tentativas nos detalhes do conteúdo aprovado.
- [ ] Diferenciação visual no Calendário Editorial (aprovado, agendado, processando, publicado e falha).
- [ ] Suíte de testes completa (OAuth, multi-tenant, criptografia, provedores com mocks, agendamento, duplicidade, rate limit e versão aprovada).
- [ ] Expansão futura (mediante aprovação): TikTok, Pinterest, Threads, YouTube, Google Business Profile e X.
