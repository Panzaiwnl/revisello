# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

As regras permanentes do projeto (restrições, multi-tenancy, convenções, validação antes de concluir) estão em AGENTS.md e valem integralmente:

@AGENTS.md

## Comandos

Se `pnpm` não estiver no PATH, use `npx -y pnpm@10.6.5 <comando>` (versão fixada em `packageManager`).

```bash
pnpm install && pnpm prisma:generate
pnpm --filter @revisello/shared build   # obrigatório em clone limpo e após editar packages/shared
pnpm dev:api                            # http://localhost:3000/api/v1 (Swagger em /api/docs)
pnpm dev:web                            # http://localhost:5173

pnpm lint
pnpm typecheck
pnpm test
pnpm build                              # shared -> api -> web, nesta ordem
```

Um único teste:

```bash
pnpm --filter @revisello/api exec jest contents.service -t "forks a new"     # Jest
pnpm --filter @revisello/web exec vitest run src/App.spec.tsx                # Vitest
pnpm --filter @revisello/shared exec vitest run -t "transition"              # Vitest
```

- `api` e `web` consomem `@revisello/shared` pelo `dist/` (CJS para a API, ESM para a web), não pelo `src/`. Sem rebuild, mudanças em shared não aparecem.
- `apps/web/e2e` usa Playwright, mas `@playwright/test` não está nas dependências; esses testes não rodam em `pnpm test`.
- `pnpm format:check` já falha em dezenas de arquivos. Não rode `pnpm format` no repositório inteiro junto com outra mudança; formate só os arquivos tocados.
- Env: `.env.example` é o template de `apps/api/.env` e de `apps/web/.env`. Quase tudo é opcional em `apps/api/src/config/env.ts`, então a API sobe sem credenciais e só falha no uso.

## Arquitetura

### Requisição na API

`main.ts` aplica prefixo `api`, versão `v1` por URI, `ValidationPipe` e `AllExceptionsFilter`. Os guards são globais, registrados em `app.module.ts`, nesta ordem: `ThrottlerGuard` → `SupabaseAuthGuard` → `OrganizationContextGuard` → `RolesGuard`.

- Rotas são autenticadas por padrão; `@Public()` libera.
- `SupabaseAuthGuard` valida o JWT localmente com `supabase.auth.getClaims()` (JWKS em cache) e confere `iss` e `aud`. Não volte a usar `getUser()`, que faz uma chamada de rede por requisição. Logout e banimento só valem quando o access token expira.
- O contexto de organização **não** é automático: só existe com `@RequireOrg()` ou `@RequireRole(MemberRole.X)` (papel mínimo, que já implica a organização). Sem um deles, `@CurrentOrg()` lança erro.
- Controllers passam `org.id` e `user.id` ao serviço; o serviço usa `PrismaService` direto, sem camada de repositório.
- Erros: lance exceções do Nest com `{ code: 'UPPER_SNAKE', message: 'texto em pt-BR' }`. O front exibe `message` diretamente.
- IDs recebidos no DTO (`contentPlanId`, `assigneeId`, `contentVersionId`...) precisam ser conferidos contra a organização e o recurso pai antes de gravar; as foreign keys não garantem isso.
- Campos `BigInt` (`sizeBytes`, `storageUsedBytes`, `maxStorageBytes`) devem virar `Number` antes da resposta, pois JSON não serializa BigInt.
- `ActivityLog` e `Notification` são gravados diretamente pelos serviços, de preferência no mesmo `$transaction` da mutação.

### Conteúdo, versões e aprovação

O fluxo atravessa `contents`, `approvals`, `portal` e `publishing`:

1. `Content` guarda status e `currentVersionId`; legenda, hashtags e mídias pertencem à `ContentVersion`.
2. `ApprovalsService.sendForApproval` trava a versão (`isLocked`), cria o `ApprovalRequest` e, opcionalmente, o `ShareLink`. O token puro só é retornado nesse momento.
3. O cliente decide em `/p/:token` (`PortalService`), que exige `ApprovalRequest` pendente e a versão atual; caso contrário, retorna 409.
4. Editar versão travada ou conteúdo aprovado cria nova versão e volta para `IN_PRODUCTION`.
5. `PublishingService` só cria publicações da versão atual e aprovada.

As transições válidas ficam em `packages/shared/src/approval-state-machine.ts`.

### Mídia

Upload em três passos: `presign` (cria `MediaAsset` `PENDING`) → PUT direto no Supabase Storage → `confirm` (`READY`, soma à cota). Binários nunca passam pela API; a leitura usa signed URLs curtas geradas por `StorageService`.

### Integrações sociais e publicação

- Cada rede implementa `SocialProviderAdapter` e é resolvida por `SocialProviderRegistry`. Para adicionar uma, atualize também `ACTIVE_SOCIAL_PROVIDERS` e `validateSocialContent` em `packages/shared/src/social-rules.ts`.
- Tokens são cifrados com AES-256-GCM por `TokenCryptoService`; obtenha-os sempre via `SocialAccountsService.getDecryptedAccessToken`, que também os renova.
- Não há worker nem fila: um cron externo chama `POST /api/v1/internal/publishing/process-due` com `PUBLISHING_CRON_SECRET`, e o processador reserva linhas com `FOR UPDATE SKIP LOCKED`. Publicação imediata roda dentro da própria requisição.
- `Publication.status` é por conta social; `Content.publicationStatus` é o agregado calculado por `syncContentPublicationStatus`.

### Frontend

- `src/features/<domínio>` contém páginas e um `*-api.ts` com as chamadas, todas via `apiRequest` (`src/lib/api-client.ts`). Token e organização são passados explicitamente, vindos de `useAuth()` e `useOrganization()`.
- Query keys começam com `['org', orgId, ...]`; a troca de organização depende disso.
- `src/lib/supabase.ts` só pode ser usado para autenticação (hoje, apenas em `auth-provider.tsx`).
- Antes de mexer em UI, leia `docs/DESIGN_SYSTEM.md`: use os tokens semânticos de `globals.css`, não cores soltas.

### Banco

- Os enums existem em dois lugares que precisam andar juntos: `apps/api/prisma/schema.prisma` e `packages/shared/src/enums.ts`.
- Não há `prisma/migrations`. `docs/supabase/initial_schema.sql` está atrás do `schema.prisma` (faltam as tabelas sociais e de publicação).
- Tabela nova precisa entrar na lista de RLS de `docs/supabase/setup.sql`.

### Testes

Os testes da API instanciam serviços com Prisma mockado à mão, inclusive `mvp-acceptance.e2e.spec.ts`. Nenhum teste toca banco real, então SQL cru, constraints e concorrência não estão cobertos.

## Onde a documentação diverge do código

- `AGENTS.md` e o PRD proíbem APIs de redes sociais na v1, mas Instagram, Facebook e LinkedIn já estão implementados (fases 8 a 12 do ROADMAP, ainda desmarcadas).
- `docs/ARCHITECTURE.md` cita eventos internos, `@nestjs/schedule`, `@Roles()`, a rota `/reset-password` e dicionários de i18n. Nada disso existe no código.
