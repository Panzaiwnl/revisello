# AGENTS.md — Instruções Permanentes para Agentes de IA

Este arquivo define regras permanentes, arquitetura e convenções que todo agente de IA deve seguir ao trabalhar no repositório **Revisello**.

---

## 1. Contexto e Arquitetura

- **Produto:** Revisello — SaaS B2B multi-tenant de gestão criativa e aprovação de conteúdos para agências, social medias e freelancers.
- **Estilo:** Monólito modular em monorepo (`pnpm workspaces`):
  - `apps/api` — NestJS + TypeScript strict + Prisma ORM + Swagger + Jest.
  - `apps/web` — React + Vite + TypeScript strict + Tailwind CSS + shadcn/ui + React Router + TanStack Query + React Hook Form + Zod + Vitest + Playwright.
  - `packages/shared` — Enums, tipos, schemas Zod e regras da máquina de estados compartilhados.
- **Serviços:** Supabase PostgreSQL, Supabase Storage (bucket privado `media` + signed URLs) e Supabase Auth.
- **Documentação fonte de verdade:** Sempre consultar `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API.md`, `docs/SECURITY.md` e `docs/ROADMAP.md` antes de implementar novas features.

---

## 2. Restrições Rígidas (Não Violar)

1. **Proibido na v1:** Docker, Docker Compose, Kubernetes, Nginx, Redis, BullMQ, microsserviços, integrações com APIs de redes sociais ou gateways de pagamento.
2. **Sem regras de negócio no frontend via Supabase:** O frontend usa Supabase **somente** para autenticação. Todas as operações de negócio e autorização passam pela API REST do NestJS (`/api/v1`).
3. **Nunca expor credenciais:** `SUPABASE_SERVICE_ROLE_KEY` e segredos JWT pertencem exclusivamente ao backend. Nunca commitar `.env`.
4. **Sem operações sem autorização:** Não executar `git commit`, `git push`, migrations em bancos remotos ou operações destrutivas sem confirmação explícita do usuário.
5. **Sem dados fictícios definitivos:** Telas, dashboard e endpoints devem consumir dados reais da API/banco (dados mock apenas em testes unitários).
6. **Sem overengineering:** Seguir SOLID e Separation of Concerns sem criar camadas/abstrações desnecessárias.

---

## 3. Regras de Multi-tenancy e Segurança

- Todo dado de negócio pertence a uma `organizationId`.
- Nunca confiar no `organizationId` enviado no body/query sem validação no `OrganizationContextGuard` contra `OrganizationMember` ativo do usuário autenticado.
- Todo serviço de domínio deve receber `organizationId` explicitamente e incluir `organizationId` em **todas** as cláusulas `where` do Prisma.
- Todo novo módulo de domínio deve incluir testes de isolamento cross-tenant (Org A não pode ler/editar/excluir recursos da Org B).
- `ShareLink`: armazenar apenas `tokenHash` (SHA-256), nunca o token puro; endpoints públicos (`/api/v1/public/portal/*`) jamais podem retornar comentários `INTERNAL` ou dados de outros clientes/organizações.
- `ApprovalStatus` e `PublicationStatus` são independentes. Toda transição de aprovação deve passar pela máquina de estados explícita. Editar conteúdo `APPROVED` obrigatoriamente gera nova `ContentVersion` e retorna para `IN_PRODUCTION`.

---

## 4. Convenções de Código e Qualidade

- **TypeScript:** `strict: true` em todos os pacotes. Evitar `any` (usar `unknown` + validação).
- **Idioma:** Código, identificadores, nomes de arquivos e commits em **inglês**; interface do usuário, mensagens de validação voltadas ao usuário e documentação de produto em **português brasileiro (`pt-BR`)**, estruturados para futura internacionalização.
- **Validação:** DTOs validados no NestJS (`ValidationPipe` com `whitelist: true` e `forbidNonWhitelisted: true`) e schemas Zod no frontend/shared.
- **Swagger:** Todos os controllers e DTOs devem possuir decorators OpenAPI adequados.
- **Execução incremental:** Trabalhar fase por fase conforme `docs/ROADMAP.md`. Antes de concluir qualquer fase ou alteração relevante, executar e validar:
  - `pnpm lint`
  - `pnpm typecheck`
  - `pnpm test`
  - `pnpm build`
- **Suposições:** Sempre documentar qualquer suposição em `docs/PRD.md` ou na resposta ao usuário quando um requisito for ambíguo.
