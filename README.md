# Revisello

Plataforma SaaS B2B multi-tenant de gestão criativa, planejamento editorial e aprovação de conteúdos para agências de marketing digital, social medias e freelancers.

## Arquitetura do Monorepo

- `apps/api` — Backend REST API em NestJS + TypeScript strict + Prisma ORM + Swagger + Jest.
- `apps/web` — Frontend em React + Vite + TypeScript strict + Tailwind CSS + shadcn/ui + TanStack Query + Vitest + Playwright.
- `packages/shared` — Enums, tipos, schemas Zod e máquina de estados compartilhados.
- `docs/` — Especificações de produto, arquitetura, banco de dados, API, segurança e roadmap.

## Pré-requisitos

- Node.js >= 20 LTS
- pnpm >= 10
- Projeto no Supabase (PostgreSQL, Auth e Storage)

## Setup Local

1. Copie `.env.example` para `apps/api/.env` e `apps/web/.env` e preencha suas credenciais do Supabase.
2. Instale as dependências:
   ```bash
   pnpm install
   ```
3. Gere o Prisma Client:
   ```bash
   pnpm prisma:generate
   ```
4. Execute em modo desenvolvimento:
   ```bash
   pnpm dev:api
   pnpm dev:web
   ```

## Scripts Principais

- `pnpm lint` — Executa ESLint em todo o monorepo.
- `pnpm typecheck` — Verifica tipos TypeScript em todos os workspaces.
- `pnpm test` — Executa testes unitários, de segurança multi-tenant e de aceitação (shared, api, web).
- `pnpm build` — Compila shared (dual CJS+ESM), api e web (com code-splitting).

## Documentação

- [PRD](docs/PRD.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelagem de Dados](docs/DATABASE.md)
- [Contratos de API](docs/API.md)
- [Segurança e Multi-tenancy](docs/SECURITY.md)
- [Roadmap](docs/ROADMAP.md)
- [Checklist de Produção](docs/PRODUCTION_CHECKLIST.md)
