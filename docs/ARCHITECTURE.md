# Arquitetura do Sistema — Revisello

> **Estilo arquitetural:** Monólito Modular em Monorepo (`pnpm workspaces`)  
> **Restrições v1:** Sem Docker, Kubernetes, Nginx, Redis, BullMQ ou microsserviços.

---

## 1. Visão Geral da Arquitetura

O Revisello é estruturado em um monorepo com duas aplicações independentes (`apps/api` e `apps/web`) e um pacote compartilhado (`packages/shared`) contendo tipos, enums, constantes e schemas Zod reutilizáveis.

```mermaid
flowchart LR
    subgraph ClientSide["Cliente (Browser / Mobile)"]
        WebApp["apps/web\nReact + Vite + Tailwind + shadcn/ui"]
        Portal["Portal Externo de Aprovação\n(/p/:token)"]
    end

    subgraph Supabase["Supabase Cloud"]
        SupaAuth["Supabase Auth\n(JWT / Sessão)"]
        SupaDB["Supabase PostgreSQL\n(Dados de Negócio)"]
        SupaStorage["Supabase Storage\n(Buckets Privados)"]
    end

    subgraph Backend["apps/api (NestJS Monólito Modular)"]
        API["REST API /api/v1\nGuards + Pipes + Filters + Interceptors"]
        Prisma["Prisma ORM"]
    end

    WebApp -- "Login / Sessão" --> SupaAuth
    WebApp -- "REST + Bearer JWT +\nX-Organization-Id" --> API
    Portal -- "REST Público\n/api/v1/public/portal/:token" --> API
    WebApp -- "Upload / Download Direto\n(Signed URLs)" --> SupaStorage
    Portal -- "Visualização Mídia\n(Signed URLs)" --> SupaStorage

    API -- "Valida JWT (JWKS)" --> SupaAuth
    API -- "Gera Signed URLs /\nExclui Objetos (Service Role)" --> SupaStorage
    API --> Prisma --> SupaDB
```

### Princípios Arquiteturais
1. **Regra de negócio centralizada no Backend:** O frontend usa o SDK do Supabase **apenas** para fluxos de autenticação (cadastro, login, logout, recuperação de senha, refresh de sessão). Toda leitura/escrita de dados de negócio e autorização passa exclusivamente pela API REST do NestJS.
2. **Isolamento Multi-tenant explícito:** Nenhuma query de domínio roda sem escopo de `organizationId` validado a partir do usuário autenticado.
3. **Upload direto (Signed URLs):** Arquivos de mídia nunca trafegam pelo servidor NestJS em payloads multipart pesados. O backend valida permissões, MIME type, tamanho e cota do plano, cria o registro `MediaAsset` em estado `PENDING` e devolve uma URL assinada de upload do Supabase Storage; após o upload, o frontend confirma a conclusão (`POST .../confirm`).
4. **Simplicidade pragmática:** SOLID, Separation of Concerns e injeção de dependências do NestJS sem abstrações redundantes (evitar wrappers genéricos desnecessários sobre o Prisma).

---

## 2. Estrutura do Monorepo

```text
/
├── apps/
│   ├── api/                        # Backend NestJS + Prisma
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # Schema de negócio
│   │   │   ├── migrations/         # Migrations versionadas
│   │   │   └── seed.ts             # Seed de planos padrão
│   │   ├── src/
│   │   │   ├── common/             # Decorators, Guards, Filters, Interceptors, Logger, Prisma
│   │   │   ├── config/             # Validação de env (Zod)
│   │   │   ├── modules/
│   │   │   │   ├── auth/           # Validação JWT Supabase + Profile sync
│   │   │   │   ├── organizations/  # Organizações, membros, convites, RBAC
│   │   │   │   ├── plans/          # Planos, assinaturas e checagem de limites
│   │   │   │   ├── clients/        # Gestão de clientes
│   │   │   │   ├── content-plans/  # Planejamentos editoriais
│   │   │   │   ├── contents/       # Conteúdos, versões e máquina de estados
│   │   │   │   ├── media/          # Supabase Storage, signed URLs, biblioteca
│   │   │   │   ├── comments/       # Comentários internos e externos
│   │   │   │   ├── approvals/      # ApprovalRequest, ApprovalDecision, ShareLink
│   │   │   │   ├── portal/         # Endpoints públicos do Portal do Cliente
│   │   │   │   ├── dashboard/      # Agregações operacionais e prévia de feed
│   │   │   │   ├── notifications/  # Central de notificações internas
│   │   │   │   └── activity-logs/  # Trilha de auditoria
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   └── test/                   # Testes de integração e isolamento multi-tenant
│   └── web/                        # Frontend React + Vite
│       ├── src/
│       │   ├── app/                # Router, providers (QueryClient, Theme, Auth, Org)
│       │   ├── components/         # UI (shadcn/ui), layout (Sidebar, Header, OrgSwitcher)
│       │   ├── features/           # Módulos por domínio (auth, dashboard, clients, calendar, contents, portal, team, settings)
│       │   ├── lib/                # api-client, supabase-client, formatters, i18n
│       │   └── styles/
│       └── e2e/                    # Testes Playwright
├── packages/
│   └── shared/                     # Tipos compartilhados, enums, schemas Zod, regras de transição
│       └── src/
├── docs/                           # Especificações (Spec-Driven Development)
├── .env.example
├── pnpm-workspace.yaml
├── package.json
├── AGENTS.md
└── README.md
```

---

## 3. Arquitetura do Backend (`apps/api`)

### Pipeline de Requisição NestJS

```text
Request
  │
  ├── 1. Helmet / CORS restritivo / Rate Limiting (@nestjs/throttler)
  ├── 2. RequestId + Structured Logger Interceptor (Pino ou Nest Logger JSON)
  ├── 3. SupabaseAuthGuard (valida JWT localmente via JWKS; ignora rotas @Public())
  ├── 4. OrganizationContextGuard (lê X-Organization-Id, valida OrganizationMember ativo)
  ├── 5. RolesGuard (verifica @Roles(...) contra o papel do membro na organização)
  ├── 6. ValidationPipe (whitelist: true, forbidNonWhitelisted: true, transform: true)
  ├── 7. Controller -> Service -> PrismaService / StorageService
  └── 8. AllExceptionsFilter (padroniza erros HTTP + sanitiza stack traces em produção)
```

### Decisões Técnicas do Backend
- **Versionamento da API:** URI versioning global `/api/v1/...` via `app.enableVersioning()`.
- **Documentação OpenAPI:** Swagger gerado em `/api/docs` (desabilitável via env em produção se desejado).
- **Configuração:** Validação estrita de variáveis de ambiente no boot com Zod (fail-fast se faltar `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, etc.).
- **Máquina de Estados de Conteúdo:** Implementada em `packages/shared` (tabela de transições permitidas) e aplicada obrigatoriamente pelo `ContentsService` / `ApprovalsService` no backend dentro de transações Prisma (`$transaction`).
- **Eventos Internos:** Uso de `@nestjs/event-emitter` (in-process, sem Redis) para desacoplar a emissão de `Notification` e `ActivityLog` dos serviços de domínio, mantendo o código pronto para futuros listeners (e-mail, WhatsApp, webhooks).
- **Notificações de prazo (sem Redis/BullMQ):** Checagem leve via `@nestjs/schedule` (cron in-process 1x/hora) ou verificação sob demanda com deduplicação por chave (`contentId + date`), evitando infraestrutura externa na v1.

---

## 4. Arquitetura do Frontend (`apps/web`)

- **Roteamento (`React Router`):**
  - Rotas públicas de autenticação: `/login`, `/register`, `/forgot-password`, `/reset-password`.
  - Rota pública do portal externo: `/p/:token` (layout isolado, sem sidebar, sem providers de organização).
  - Rota de onboarding: `/onboarding` (autenticado, sem organização selecionada).
  - Rotas protegidas da aplicação: `/app/*` (exige sessão + organização ativa):
    - `/app/dashboard`
    - `/app/clients`, `/app/clients/:clientId`
    - `/app/calendar` (mensal, semanal, lista)
    - `/app/contents`, `/app/contents/:contentId`
    - `/app/approvals` (central de aprovações)
    - `/app/feed-preview` (prévia do feed Instagram)
    - `/app/library` (biblioteca de arquivos)
    - `/app/team`
    - `/app/settings`
    - `/app/billing` (planos e assinatura)
- **Estado de Servidor:** `TanStack Query` com chaves de cache sempre prefixadas pelo `organizationId` ativo (`['org', orgId, 'clients', ...]`). Ao trocar de organização, o cache é isolado/invalidado automaticamente para impedir vazamento visual entre tenants.
- **Formulários:** `React Hook Form` + `Zod` (reutilizando schemas de `packages/shared`).
- **UI e Design System:** `Tailwind CSS` + `shadcn/ui` + `Lucide React`, com suporte nativo a tema claro e escuro (`class` strategy).
- **Internacionalização (i18n):** Textos centralizados em dicionários `pt-BR` (estrutura pronta para `react-i18next` ou catálogo tipado leve) evitando strings hardcoded espalhadas nos componentes críticos.

---

## 5. Fluxo de Upload e Versionamento de Mídia

```mermaid
sequenceDiagram
    participant U as Frontend (Web)
    participant API as NestJS API
    participant DB as PostgreSQL (Prisma)
    participant ST as Supabase Storage

    U->>API: POST /api/v1/media/presign (fileName, mimeType, sizeBytes, clientId, contentId?)
    API->>API: Valida RBAC, MIME, tamanho e cota de storage do Plano
    API->>ST: createSignedUploadUrl(orgId/clientId/uuid-file)
    ST-->>API: signedUrl + token + storagePath
    API->>DB: Cria MediaAsset (status: PENDING)
    API-->>U: { assetId, uploadUrl, storagePath }

    U->>ST: PUT uploadUrl (arquivo binário direto)
    ST-->>U: 200 OK

    U->>API: POST /api/v1/media/:assetId/confirm
    API->>ST: Verifica existência/metadados do objeto
    API->>DB: Atualiza MediaAsset (status: READY) e storageUsedBytes
    API-->>U: MediaAsset confirmado + signedReadUrl temporária
```

---

## 6. Riscos Técnicos e Mitigações

| Risco | Impacto | Mitigação |
| :--- | :--- | :--- |
| **Vazamento cross-tenant por query sem filtro** | Crítico | `OrganizationContextGuard` obrigatório + helper/serviços exigindo `organizationId` como primeiro parâmetro + testes automatizados de isolamento cross-tenant em todos os módulos. |
| **Desincronia entre `auth.users` e `Profile`** | Alto | Provisionamento idempotente (`upsert`) de `Profile` no primeiro acesso autenticado (`GET /auth/me`) + documentação de trigger SQL opcional no Supabase. |
| **Arquivos órfãos no Storage** | Médio | `MediaAsset` nasce como `PENDING`; limpeza periódica ou ao excluir conteúdo/versão remove o objeto no Storage dentro de fluxo controlado. |
| **Aprovação de versão desatualizada (race condition)** | Alto | `ApprovalDecision` exige `contentVersionId` explícito; se o conteúdo já tiver versão mais recente ou não estiver em `AWAITING_APPROVAL`, a API rejeita com `409 Conflict`. |
| **Limitação de Rate Limit em memória (sem Redis)** | Baixo (v1) | `@nestjs/throttler` in-memory é suficiente para instância única na v1; interface pronta para migrar storage para Redis quando escalar horizontalmente. |
