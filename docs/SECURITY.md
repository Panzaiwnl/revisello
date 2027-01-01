# Segurança e Multi-tenancy — Revisello

---

## 1. Modelo de Isolamento Multi-tenant

O Revisello adota banco de dados PostgreSQL compartilhado com **isolamento lógico obrigatório via `organizationId`**.

### Regras Invioláveis
1. **Nunca confiar apenas no `organizationId` recebido do cliente:** O `OrganizationContextGuard` extrai `userId` do JWT validado pelo Supabase Auth e verifica no banco se existe `OrganizationMember` com `status = ACTIVE` para `(organizationId, userId)`. Caso contrário, retorna `403 Forbidden`.
2. **Escopo explícito em toda consulta e mutação:** Todo método de serviço de domínio recebe `organizationId` derivado exclusivamente do contexto validado do request (`@CurrentOrg()`), nunca do `body` ou `query`.
3. **Verificação de pertencimento em chaves estrangeiras compostas:** Ao criar um `Content`, verificar se `clientId` e `contentPlanId` pertencem à mesma `organizationId`. Ao vincular `MediaAsset` a um `ContentVersion`, validar que ambos pertencem à mesma `organizationId` e `clientId`.
4. **Identificadores não sequenciais:** Todas as entidades utilizam UUIDv4, mitigando enumeração de IDs.
5. **Testes automatizados de isolamento:** Toda entidade de domínio deve possuir testes automatizados tentando acessar, editar ou excluir recursos da Organização B usando um token válido da Organização A (esperado: `403` ou `404`, nunca `200`).

---

## 2. Autenticação (Supabase Auth + NestJS)

- O frontend realiza cadastro, login, logout e recuperação de senha via Supabase Auth.
- O backend NestJS valida o JWT recebido em `Authorization: Bearer <token>` com `supabase.auth.getClaims()`, que confere assinatura e `exp` localmente usando a chave pública JWKS do projeto (`SUPABASE_URL/auth/v1/.well-known/jwks.json`, em cache por 10 minutos). O `SupabaseAuthGuard` confere também `iss` e `aud`.
- **Revogação:** logout, banimento ou exclusão no Supabase Auth só têm efeito na API quando o access token expira (1 hora por padrão). A remoção de um membro da organização vale na requisição seguinte, pois `OrganizationMember` é consultado no banco a cada chamada.
- Se o projeto voltar a usar chave HS256, `getClaims()` passa a consultar o Supabase Auth pela rede em toda requisição.
- A chave `SUPABASE_SERVICE_ROLE_KEY` existe **exclusivamente** nas variáveis de ambiente do backend e nunca é exposta ao frontend ou em logs.

---

## 3. Autorização Baseada em Papéis (RBAC)

Hierarquia de referência: `OWNER > ADMIN > MANAGER > CREATOR > VIEWER`.

| Recurso / Ação | OWNER | ADMIN | MANAGER | CREATOR | VIEWER |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Configurações da organização e plano | Sim | Sim | Não | Não | Não |
| Promover/rebaixar/remover `OWNER` | Sim | Não | Não | Não | Não |
| Convidar, editar e remover membros | Sim | Sim | Não | Não | Não |
| Cadastrar e editar clientes | Sim | Sim | Sim | Não | Não |
| Arquivar / restaurar clientes | Sim | Sim | Não | Não | Não |
| Criar e editar planejamentos | Sim | Sim | Sim | Não | Não |
| Criar, editar conteúdos e subir mídias | Sim | Sim | Sim | Sim | Não |
| Enviar para aprovação / gerar ShareLink | Sim | Sim | Sim | Não | Não |
| Revogar ShareLink | Sim | Sim | Sim | Não | Não |
| Comentários internos e externos | Sim | Sim | Sim | Sim | Não |
| Excluir mídias do Storage | Sim | Sim | Sim | Não | Não |
| Visualizar dashboard, calendário, prévia e biblioteca | Sim | Sim | Sim | Sim | Sim |

---

## 4. Segurança do Portal Externo (`ShareLink`)

1. **Geração de Token:** `crypto.randomBytes(32).toString('base64url')` (256 bits de entropia).
2. **Armazenamento:** Apenas o hash `SHA-256` do token é armazenado em `ShareLink.tokenHash`. O token original é exibido ao usuário apenas no momento da criação.
3. **Validação:** Em cada requisição a `/api/v1/public/portal/:token/*`, o backend calcula `SHA-256(token)`, busca o `ShareLink` e valida:
   - Existência do registro.
   - `revokedAt === null`.
   - `expiresAt > now()`.
   - Escopo: o `contentId` solicitado pertence exatamente ao `contentId` ou `contentPlanId` e `clientId` do `ShareLink`.
4. **Sanitização de Dados:** Endpoints do portal utilizam DTOs de resposta dedicados que **nunca** incluem comentários `INTERNAL`, dados de membros internos (e-mail, papéis), dados de assinatura ou recursos de outros clientes.
5. **Auditoria de Decisões:** Toda aprovação ou solicitação de alteração grava `approverName`, `approverEmail` (quando informado), `decidedAt`, `ipAddress`, `userAgent`, `shareLinkId` e `contentVersionId`.

---

## 5. Segurança de Uploads e Supabase Storage

- **Buckets Privados:** Bucket `media` configurado como privado (`public = false`).
- **Whitelist de MIME Types:**
  - Imagens: `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
  - Vídeos: `video/mp4`, `video/quicktime`, `video/webm`.
  - Documentos: `application/pdf`.
- **Limites de Tamanho:** Imagens ≤ 15 MB, Documentos ≤ 25 MB, Vídeos ≤ 150 MB (configuráveis via env) + verificação da cota `Plan.maxStorageBytes`.
- **Path Determinístico e Sanitizado:** `{organizationId}/{clientId}/{assetId}-{sanitizedName}` evitando path traversal (`../`) e sobrescrita acidental.
- **URLs Assinadas com Expiração Curta:**
  - Upload signed URL: validade de 10 minutos.
  - Leitura signed URL: validade de 15 minutos (renovada sob demanda pela API).

---

## 6. Hardening da Aplicação Web e API

- **Headers HTTP:** `helmet` habilitado no NestJS com CSP adequada.
- **CORS Restritivo:** `origin` configurado estritamente via `CORS_ORIGINS` (nunca `*` com credenciais).
- **Rate Limiting (`@nestjs/throttler`):**
  - Padrão autenticado: 120 req/min por IP/usuário.
  - Portal público (`/public/portal/*`): 60 req/min por IP (e 20 ações de escrita/min por IP/token).
- **Validação Estrita:** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` no backend e validação Zod no frontend.
- **Proteção contra XSS:** React escapa renderização por padrão; proibido uso de `dangerouslySetInnerHTML`; validação/sanitização de URLs de redes sociais (permitir apenas `http://` e `https://`).
- **Proteção contra CSRF:** Autenticação via `Authorization: Bearer` (não baseada em cookies de sessão automáticos), eliminando vetor clássico de CSRF na API REST.
- **Minimização de Dados e Logs:** Nunca logar tokens JWT, tokens de `ShareLink`, senhas ou chaves de API. Logs estruturados mascaram headers sensíveis (`authorization`).
- **Políticas Supabase (Defesa em Profundidade):** RLS habilitado com *deny-all* para `anon` e `authenticated` nas tabelas de negócio no PostgREST, prevenindo acesso direto pelo SDK do cliente.
