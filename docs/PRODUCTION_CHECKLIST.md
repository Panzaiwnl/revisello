# Checklist de Produção e Revisão de Segurança — Revisello

## 1. Variáveis de Ambiente e Segredos
- [ ] `NODE_ENV=production` na API NestJS.
- [ ] `SWAGGER_ENABLED=false` em produção (ou protegido por rede privada).
- [ ] `CORS_ORIGINS` restrito exclusivamente ao(s) domínio(s) HTTPS oficiais do frontend (nunca `*`).
- [ ] `SUPABASE_SERVICE_ROLE_KEY` configurada **apenas** no ambiente do backend; jamais presente em variáveis `VITE_*`.
- [ ] Nenhum arquivo `.env` commitado no repositório Git.

## 2. Banco de Dados e Supabase
- [ ] Schema aplicado via [initial_schema.sql](file:///C:/Users/pedro/OneDrive/Ambiente%20de%20Trabalho/Aprova/docs/supabase/initial_schema.sql) (ou `prisma migrate deploy`).
- [ ] Planos padrão (`FREE`, `STARTER`, `AGENCY`), bucket privado `media` e RLS *deny-all* aplicados via [setup.sql](file:///C:/Users/pedro/OneDrive/Ambiente%20de%20Trabalho/Aprova/docs/supabase/setup.sql).
- [ ] `DATABASE_URL` usando Connection Pooler (Transaction/Session Pooler) em produção.
- [ ] Supabase Auth: confirmação de e-mail ativada, `Site URL` e `Redirect URLs` apontando para o domínio HTTPS de produção.

## 3. Segurança e Multi-tenancy (Verificados na v1)
- [x] `SupabaseAuthGuard` global validando JWT via JWKS oficial do Supabase.
- [x] `OrganizationContextGuard` validando `X-Organization-Id` contra `OrganizationMember` ativo.
- [x] `RolesGuard` aplicando hierarquia RBAC (`OWNER > ADMIN > MANAGER > CREATOR > VIEWER`).
- [x] `ValidationPipe` global com `whitelist: true` e `forbidNonWhitelisted: true`.
- [x] `helmet()` e `@nestjs/throttler` ativos globalmente (com limite mais restrito em `/public/portal/*`).
- [x] `ShareLink` e `Invitation` armazenam apenas `tokenHash` (SHA-256), nunca tokens puros.
- [x] Portal externo (`/public/portal/:token/*`) jamais retorna comentários `INTERNAL` nem dados de outros clientes/organizações.
- [x] Upload de mídias direto via URLs assinadas com whitelist de MIME types, limite por tipo e cota de plano.
- [x] Testes automatizados cobrindo isolamento cross-tenant em todos os módulos de domínio.

## 4. Performance e Build
- [x] Frontend com code-splitting por rota (`React.lazy` + `Suspense`), mantendo o carregamento inicial leve (inclusive no Portal Externo mobile-first).
- [x] Índices compostos no PostgreSQL iniciando por `organizationId`.
- [x] Comandos de validação passando sem erros:
  - `pnpm build`
  - `pnpm lint`
  - `pnpm typecheck`
  - `pnpm test`
