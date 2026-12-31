# Modelagem de Dados — Revisello

> **SGBD:** PostgreSQL (Supabase)  
> **ORM:** Prisma ORM (migrations controladas em `apps/api/prisma/migrations`)  
> **Chaves Primárias:** UUID (`@id @default(uuid())`), exceto `Profile.id` que espelha `auth.users.id` (UUID do Supabase Auth).

---

## 1. Diagrama Entidade-Relacionamento (Visão Geral)

```mermaid
erDiagram
    Profile ||--o{ OrganizationMember : "participa"
    Organization ||--o{ OrganizationMember : "possui"
    Organization ||--o{ Invitation : "envia"
    Organization ||--|| Subscription : "assina"
    Plan ||--o{ Subscription : "define"
    Organization ||--o{ Client : "gerencia"
    Client ||--o{ ContentPlan : "possui"
    ContentPlan ||--o{ Content : "agrupa"
    Client ||--o{ Content : "recebe"
    Content ||--o{ ContentVersion : "versiona"
    ContentVersion ||--o{ MediaAsset : "contem"
    Client ||--o{ MediaAsset : "armazena"
    Content ||--o{ Comment : "possui"
    ContentVersion ||--o{ Comment : "referencia"
    Content ||--o{ ApprovalRequest : "solicita"
    ContentVersion ||--o{ ApprovalRequest : "submete"
    ApprovalRequest ||--o{ ApprovalDecision : "registra"
    Organization ||--o{ ShareLink : "emite"
    Client ||--o{ ShareLink : "acessa"
    Organization ||--o{ Notification : "notifica"
    Organization ||--o{ ActivityLog : "audita"
```

---

## 2. Enums de Domínio

| Enum | Valores |
| :--- | :--- |
| `MemberRole` | `OWNER`, `ADMIN`, `MANAGER`, `CREATOR`, `VIEWER` |
| `MemberStatus` | `ACTIVE`, `INACTIVE` |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED` |
| `ClientStatus` | `ACTIVE`, `ARCHIVED` |
| `ContentPlanStatus` | `DRAFT`, `ACTIVE`, `COMPLETED`, `ARCHIVED` |
| `ContentType` | `IMAGE`, `CAROUSEL`, `VIDEO`, `REELS`, `STORIES`, `TEXT`, `BANNER`, `GENERIC` |
| `SocialPlatform` | `INSTAGRAM`, `FACEBOOK`, `LINKEDIN`, `TIKTOK`, `YOUTUBE`, `OTHER` |
| `ApprovalStatus` | `DRAFT`, `IN_PRODUCTION`, `INTERNAL_REVIEW`, `AWAITING_APPROVAL`, `CHANGES_REQUESTED`, `APPROVED`, `ARCHIVED` |
| `PublicationStatus` | `UNSCHEDULED`, `SCHEDULED`, `PUBLISHED`, `CANCELLED` |
| `MediaAssetStatus` | `PENDING`, `READY`, `DELETED` |
| `MediaAssetKind` | `IMAGE`, `VIDEO`, `DOCUMENT` |
| `CommentType` | `INTERNAL`, `EXTERNAL`, `CHANGE_REQUEST`, `APPROVAL_NOTE` |
| `ApprovalRequestStatus` | `PENDING`, `APPROVED`, `CHANGES_REQUESTED`, `CANCELLED`, `SUPERSEDED` |
| `ApprovalDecisionType` | `APPROVED`, `CHANGES_REQUESTED` |
| `ShareLinkScope` | `CONTENT`, `CONTENT_PLAN` |
| `NotificationType` | `CONTENT_SENT_FOR_APPROVAL`, `CONTENT_APPROVED`, `CHANGES_REQUESTED`, `NEW_COMMENT`, `MEMBER_INVITED`, `UPCOMING_DEADLINE` |
| `SubscriptionStatus` | `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELLED` |

---

## 3. Especificação das 17 Entidades

### 3.1 `Profile`
Espelho leve de `auth.users` do Supabase Auth (sem senhas ou credenciais).
- `id`: `UUID` (PK, igual a `auth.users.id`)
- `email`: `String` (`@unique`)
- `fullName`: `String`
- `avatarUrl`: `String?`
- `locale`: `String` (`@default("pt-BR")`)
- `createdAt`, `updatedAt`: `DateTime`

### 3.2 `Organization`
Tenant principal (agência, empresa ou freelancer).
- `id`: `UUID` (PK)
- `name`: `String`
- `slug`: `String` (`@unique`)
- `logoUrl`: `String?`
- `storageUsedBytes`: `BigInt` (`@default(0)`)
- `settings`: `Json` (`@default("{}")`)
- `createdAt`, `updatedAt`: `DateTime`

### 3.3 `OrganizationMember`
Vínculo entre `Profile` e `Organization` (um usuário pode pertencer a múltiplas organizações).
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `profileId`: `UUID` (FK -> `Profile`, `onDelete: Cascade`)
- `role`: `MemberRole`
- `status`: `MemberStatus` (`@default(ACTIVE)`)
- `joinedAt`: `DateTime` (`@default(now())`)
- `createdAt`, `updatedAt`: `DateTime`
- **Restrições:** `@@unique([organizationId, profileId])`, `@@index([profileId])`

### 3.4 `Invitation`
Convites de novos membros para uma organização.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `email`: `String`
- `role`: `MemberRole`
- `tokenHash`: `String` (`@unique`) — SHA-256 do token de convite
- `status`: `InvitationStatus` (`@default(PENDING)`)
- `invitedById`: `UUID` (FK -> `Profile`)
- `expiresAt`: `DateTime`
- `acceptedAt`: `DateTime?`
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, status])`, `@@index([email, status])`

### 3.5 `Client`
Clientes atendidos pela organização.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `name`: `String`
- `companyName`: `String?`
- `logoUrl`: `String?`
- `email`: `String?`
- `phone`: `String?`
- `segment`: `String?`
- `socialLinks`: `Json` (`@default("{}")`) — ex: `{ instagram, facebook, linkedin, tiktok, website }`
- `brandIdentity`: `Json` (`@default("{}")`) — ex: `{ primaryColor, secondaryColor, fonts, notes }`
- `notes`: `String?`
- `status`: `ClientStatus` (`@default(ACTIVE)`)
- `archivedAt`: `DateTime?`
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, status])`, `@@index([organizationId, name])`

### 3.6 `ContentPlan`
Planejamento editorial por cliente e período.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `clientId`: `UUID` (FK -> `Client`, `onDelete: Cascade`)
- `title`: `String`
- `description`: `String?`
- `startDate`: `DateTime`
- `endDate`: `DateTime`
- `status`: `ContentPlanStatus` (`@default(DRAFT)`)
- `createdById`: `UUID` (FK -> `Profile`)
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, clientId])`, `@@index([organizationId, startDate, endDate])`

### 3.7 `Content`
Unidade principal de conteúdo criativo.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `clientId`: `UUID` (FK -> `Client`, `onDelete: Cascade`)
- `contentPlanId`: `UUID?` (FK -> `ContentPlan`, `onDelete: SetNull`)
- `assigneeId`: `UUID?` (FK -> `Profile`, `onDelete: SetNull`)
- `createdById`: `UUID` (FK -> `Profile`)
- `title`: `String`
- `type`: `ContentType`
- `platform`: `SocialPlatform`
- `approvalStatus`: `ApprovalStatus` (`@default(DRAFT)`)
- `publicationStatus`: `PublicationStatus` (`@default(UNSCHEDULED)`)
- `scheduledAt`: `DateTime?`
- `currentVersionId`: `UUID?` (referência lógica à versão ativa atual)
- `currentVersionNumber`: `Int` (`@default(1)`)
- `archivedAt`: `DateTime?`
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:**
  - `@@index([organizationId, clientId, approvalStatus])`
  - `@@index([organizationId, scheduledAt])`
  - `@@index([organizationId, assigneeId])`
  - `@@index([organizationId, contentPlanId])`

### 3.8 `ContentVersion`
Snapshot imutável (após envio para aprovação) de cada versão de um conteúdo.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `contentId`: `UUID` (FK -> `Content`, `onDelete: Cascade`)
- `versionNumber`: `Int`
- `description`: `String?`
- `caption`: `String?`
- `hashtags`: `String[]` (`@default([])`)
- `changeSummary`: `String?` — resumo do que mudou nesta versão
- `isLocked`: `Boolean` (`@default(false)`) — travada ao enviar para aprovação ou aprovar
- `createdById`: `UUID` (FK -> `Profile`)
- `createdAt`, `updatedAt`: `DateTime`
- **Restrições:** `@@unique([contentId, versionNumber])`, `@@index([organizationId, contentId])`

### 3.9 `MediaAsset`
Metadados de arquivos armazenados no Supabase Storage.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `clientId`: `UUID` (FK -> `Client`, `onDelete: Cascade`)
- `contentId`: `UUID?` (FK -> `Content`, `onDelete: SetNull`)
- `contentVersionId`: `UUID?` (FK -> `ContentVersion`, `onDelete: SetNull`)
- `uploadedById`: `UUID` (FK -> `Profile`)
- `bucket`: `String` (`@default("media")`)
- `storagePath`: `String` (`@unique`) — formato: `{organizationId}/{clientId}/{assetId}-{sanitizedFileName}`
- `fileName`: `String`
- `mimeType`: `String`
- `kind`: `MediaAssetKind`
- `sizeBytes`: `BigInt`
- `width`: `Int?`
- `height`: `Int?`
- `durationSeconds`: `Int?`
- `sortOrder`: `Int` (`@default(0)`)
- `status`: `MediaAssetStatus` (`@default(PENDING)`)
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, clientId, status])`, `@@index([contentVersionId, sortOrder])`

### 3.10 `Comment`
Comentários internos da equipe e externos do cliente.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `contentId`: `UUID` (FK -> `Content`, `onDelete: Cascade`)
- `contentVersionId`: `UUID` (FK -> `ContentVersion`, `onDelete: Cascade`)
- `type`: `CommentType`
- `body`: `String`
- `authorProfileId`: `UUID?` (FK -> `Profile`, `onDelete: SetNull`) — preenchido para comentários internos
- `externalAuthorName`: `String?` — preenchido para comentários do cliente
- `externalAuthorEmail`: `String?`
- `shareLinkId`: `UUID?` (FK -> `ShareLink`, `onDelete: SetNull`)
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, contentId, createdAt])`, `@@index([contentVersionId])`

### 3.11 `ApprovalRequest`
Solicitação formal de aprovação de uma versão específica do conteúdo.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `contentId`: `UUID` (FK -> `Content`, `onDelete: Cascade`)
- `contentVersionId`: `UUID` (FK -> `ContentVersion`, `onDelete: Cascade`)
- `requestedById`: `UUID` (FK -> `Profile`)
- `status`: `ApprovalRequestStatus` (`@default(PENDING)`)
- `dueAt`: `DateTime?` — prazo esperado de aprovação (usado para cálculo de aprovações atrasadas)
- `resolvedAt`: `DateTime?`
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, status, dueAt])`, `@@index([contentId, contentVersionId])`

### 3.12 `ApprovalDecision`
Decisão registrada pelo cliente (ou aprovador autorizado) sobre um `ApprovalRequest`.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `approvalRequestId`: `UUID` (FK -> `ApprovalRequest`, `onDelete: Cascade`)
- `contentVersionId`: `UUID` (FK -> `ContentVersion`, `onDelete: Cascade`)
- `shareLinkId`: `UUID?` (FK -> `ShareLink`, `onDelete: SetNull`)
- `decision`: `ApprovalDecisionType`
- `feedback`: `String?`
- `approverName`: `String`
- `approverEmail`: `String?`
- `decidedByProfileId`: `UUID?` (FK -> `Profile`, `onDelete: SetNull`)
- `ipAddress`: `String?`
- `userAgent`: `String?`
- `decidedAt`: `DateTime` (`@default(now())`)
- **Índices:** `@@index([organizationId, decidedAt])`, `@@index([approvalRequestId])`

### 3.13 `ShareLink`
Link externo seguro para acesso ao Portal de Aprovação sem login.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `clientId`: `UUID` (FK -> `Client`, `onDelete: Cascade`)
- `scope`: `ShareLinkScope` (`CONTENT` ou `CONTENT_PLAN`)
- `contentId`: `UUID?` (FK -> `Content`, `onDelete: Cascade`)
- `contentPlanId`: `UUID?` (FK -> `ContentPlan`, `onDelete: Cascade`)
- `tokenHash`: `String` (`@unique`) — SHA-256 do token criptográfico (nunca armazenar token puro)
- `label`: `String?`
- `createdById`: `UUID` (FK -> `Profile`)
- `expiresAt`: `DateTime`
- `revokedAt`: `DateTime?`
- `lastAccessedAt`: `DateTime?`
- `accessCount`: `Int` (`@default(0)`)
- `createdAt`, `updatedAt`: `DateTime`
- **Índices:** `@@index([organizationId, clientId])`, `@@index([tokenHash])`

### 3.14 `Notification`
Notificações in-app para membros da organização.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `recipientId`: `UUID` (FK -> `Profile`, `onDelete: Cascade`)
- `type`: `NotificationType`
- `title`: `String`
- `message`: `String`
- `entityType`: `String?` (ex: `CONTENT`, `INVITATION`)
- `entityId`: `UUID?`
- `dedupeKey`: `String?` — evita duplicidade (ex: aviso diário de prazo)
- `readAt`: `DateTime?`
- `createdAt`: `DateTime` (`@default(now())`)
- **Índices:** `@@index([organizationId, recipientId, readAt, createdAt])`, `@@unique([recipientId, dedupeKey])`

### 3.15 `ActivityLog`
Trilha imutável de auditoria operacional e de segurança.
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (FK -> `Organization`, `onDelete: Cascade`)
- `actorProfileId`: `UUID?` (FK -> `Profile`, `onDelete: SetNull`)
- `externalActorName`: `String?`
- `action`: `String` (ex: `CONTENT_CREATED`, `STATUS_CHANGED`, `VERSION_CREATED`, `APPROVAL_GRANTED`, `SHARE_LINK_REVOKED`)
- `entityType`: `String`
- `entityId`: `UUID`
- `contentVersionId`: `UUID?`
- `metadata`: `Json` (`@default("{}")`) — ex: `{ fromStatus, toStatus, versionNumber }`
- `createdAt`: `DateTime` (`@default(now())`)
- **Índices:** `@@index([organizationId, createdAt])`, `@@index([organizationId, entityType, entityId])`

### 3.16 `Plan`
Definição de planos de assinatura da plataforma.
- `id`: `UUID` (PK)
- `code`: `String` (`@unique`) — ex: `FREE`, `STARTER`, `AGENCY`, `SCALE`
- `name`: `String`
- `description`: `String?`
- `priceMonthlyCents`: `Int` (`@default(0)`)
- `maxClients`: `Int`
- `maxMembers`: `Int`
- `maxStorageBytes`: `BigInt`
- `features`: `Json` (`@default("{}")`)
- `isActive`: `Boolean` (`@default(true)`)
- `createdAt`, `updatedAt`: `DateTime`

### 3.17 `Subscription`
Vínculo de assinatura da organização com um `Plan` (preparado para Stripe/gateway futuro).
- `id`: `UUID` (PK)
- `organizationId`: `UUID` (`@unique`, FK -> `Organization`, `onDelete: Cascade`)
- `planId`: `UUID` (FK -> `Plan`)
- `status`: `SubscriptionStatus` (`@default(ACTIVE)`)
- `externalProvider`: `String?` (ex: `STRIPE`, `MANUAL`)
- `externalCustomerId`: `String?`
- `externalSubscriptionId`: `String?`
- `currentPeriodStart`: `DateTime` (`@default(now())`)
- `currentPeriodEnd`: `DateTime?`
- `createdAt`, `updatedAt`: `DateTime`

---

## 4. Configurações Específicas do Supabase (Fora das Migrations Prisma)

Conforme exigido na seção 20, configurações nativas do Supabase serão versionadas em `docs/supabase/` (SQL de referência) separadamente das migrations do Prisma:

1. **Bucket de Storage:** Criar bucket privado chamado `media` (`public = false`).
2. **RLS (Row Level Security):** Habilitar RLS nas tabelas do schema `public` com política padrão *deny-all* para a role `anon` e `authenticated` via PostgREST, garantindo que nenhum cliente web acesse tabelas de negócio diretamente pelo SDK do Supabase (todo acesso de negócio ocorre via API NestJS autenticada).
3. **Storage Policies:** Bloquear acesso público direto ao bucket `media`; permitir leitura/escrita apenas via URLs assinadas emitidas pelo backend (`service_role`).
4. **Auth Settings:** Habilitar confirmação de e-mail, configurar URLs de redirecionamento permitidas (`SITE_URL`, `/reset-password`, `/auth/callback`).
