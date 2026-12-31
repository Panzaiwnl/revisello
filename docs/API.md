# Contratos e Endpoints da API — Revisello

> **Base URL:** `/api/v1`  
> **Documentação Interativa:** `/api/docs` (Swagger / OpenAPI 3.0)  
> **Formato:** `application/json` (UTF-8)

---

## 1. Convenções Gerais

### Autenticação e Contexto Multi-tenant
- **Rotas autenticadas:** Header `Authorization: Bearer <supabase_access_token>` obrigatório.
- **Rotas escopadas por organização:** Header `X-Organization-Id: <organization_uuid>` obrigatório (validado contra `OrganizationMember` ativo do usuário).
- **Rotas públicas do portal externo:** `/api/v1/public/portal/:token/*` (sem JWT; autenticadas via token criptográfico do `ShareLink`).

### Paginação Padrão
Query params aceitos em listagens:
- `page` (default `1`, min `1`)
- `limit` (default `20`, max `100`)
- `search` (opcional)
- `sortBy` / `sortOrder` (`asc` | `desc`)

Formato de resposta paginada:
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

### Formato Padrão de Erro
```json
{
  "statusCode": 422,
  "error": "Unprocessable Entity",
  "code": "INVALID_STATUS_TRANSITION",
  "message": "Não é possível transicionar de DRAFT diretamente para APPROVED.",
  "details": [],
  "timestamp": "2026-03-01T12:00:00.000Z",
  "path": "/api/v1/contents/uuid/status",
  "requestId": "req_01J..."
}
```

---

## 2. Mapa de Endpoints (`/api/v1`)

### 2.1 Saúde e Sistema
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Público | Status da API e conectividade com o banco. |

### 2.2 Autenticação e Perfil (`/auth`)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/auth/me` | JWT | Retorna `Profile` (faz upsert idempotente na 1ª chamada), organizações do usuário e convites pendentes. |
| `PATCH` | `/auth/me` | JWT | Atualiza `fullName`, `avatarUrl` e `locale`. |

### 2.3 Organizações, Equipe e Convites (`/organizations`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/organizations` | JWT | Lista organizações onde o usuário é membro ativo. |
| `POST` | `/organizations` | JWT | Cria organização, vincula criador como `OWNER` e atribui plano padrão (`FREE`). |
| `GET` | `/organizations/current` | Org / `VIEWER+` | Detalhes da organização ativa + uso vs limites do plano. |
| `PATCH` | `/organizations/current` | Org / `ADMIN+` | Atualiza nome, logo e configurações da organização. |
| `GET` | `/organizations/current/members` | Org / `VIEWER+` | Lista membros ativos da organização. |
| `PATCH` | `/organizations/current/members/:memberId` | Org / `ADMIN+` | Altera papel (`role`) de um membro (apenas `OWNER` pode promover/rebaixar `OWNER`). |
| `DELETE` | `/organizations/current/members/:memberId` | Org / `ADMIN+` | Remove membro (bloqueia remoção do último `OWNER`). |
| `GET` | `/organizations/current/invitations` | Org / `ADMIN+` | Lista convites da organização. |
| `POST` | `/organizations/current/invitations` | Org / `ADMIN+` | Cria convite (valida limite `maxMembers` do plano) e retorna link de aceite. |
| `DELETE` | `/organizations/current/invitations/:invitationId` | Org / `ADMIN+` | Revoga convite pendente. |
| `POST` | `/invitations/:token/accept` | JWT | Aceita convite pendente para o e-mail do usuário autenticado. |

### 2.4 Clientes (`/clients`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/clients` | Org / `VIEWER+` | Lista clientes com filtros (`status`, `search`) e paginação. |
| `POST` | `/clients` | Org / `MANAGER+` | Cadastra cliente (valida limite `maxClients` do plano). |
| `GET` | `/clients/:clientId` | Org / `VIEWER+` | Detalhes do cliente + contadores de planejamentos, conteúdos e aprovações. |
| `PATCH` | `/clients/:clientId` | Org / `MANAGER+` | Atualiza dados cadastrais, redes sociais e identidade visual. |
| `POST` | `/clients/:clientId/archive` | Org / `ADMIN+` | Arquiva cliente (`status = ARCHIVED`). |
| `POST` | `/clients/:clientId/restore` | Org / `ADMIN+` | Restaura cliente arquivado (revalida limite `maxClients`). |

### 2.5 Planejamentos Editoriais (`/content-plans`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/content-plans` | Org / `VIEWER+` | Lista planejamentos (filtros: `clientId`, `status`, `startDate`, `endDate`). |
| `POST` | `/content-plans` | Org / `MANAGER+` | Cria planejamento para um cliente e período. |
| `GET` | `/content-plans/:planId` | Org / `VIEWER+` | Detalhes do planejamento e resumo de conteúdos por status. |
| `PATCH` | `/content-plans/:planId` | Org / `MANAGER+` | Edita título, período, descrição ou status do planejamento. |
| `DELETE` | `/content-plans/:planId` | Org / `ADMIN+` | Arquiva ou remove planejamento vazio. |

### 2.6 Conteúdos, Versões e Workflow (`/contents`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/contents` | Org / `VIEWER+` | Lista conteúdos (filtros: `clientId`, `contentPlanId`, `assigneeId`, `platform`, `type`, `approvalStatus`, `from`, `to`, `search`). Usado para Lista, Calendário Mensal/Semanal e Prévia de Feed. |
| `POST` | `/contents` | Org / `CREATOR+` | Cria conteúdo e sua `ContentVersion` v1 inicial (`approvalStatus = DRAFT`). |
| `GET` | `/contents/:contentId` | Org / `VIEWER+` | Detalhes completos do conteúdo, versão atual, mídias (com signed URLs), histórico de versões e decisões. |
| `PATCH` | `/contents/:contentId` | Org / `CREATOR+` | Atualiza metadados e/ou texto da versão atual (se a versão estiver travada/aprovada, exige criação de nova versão). |
| `POST` | `/contents/:contentId/versions` | Org / `CREATOR+` | Cria nova `ContentVersion` (vN+1) copiando ou atualizando textos/mídias; se estava `APPROVED` ou `CHANGES_REQUESTED`, transiciona para `IN_PRODUCTION`. |
| `GET` | `/contents/:contentId/versions` | Org / `VIEWER+` | Lista histórico completo de versões com mídias e decisões associadas. |
| `PATCH` | `/contents/:contentId/status` | Org / `CREATOR+` | Executa transição controlada na máquina de estados de aprovação. |
| `PATCH` | `/contents/:contentId/publication-status` | Org / `MANAGER+` | Atualiza `publicationStatus` (`UNSCHEDULED`, `SCHEDULED`, `PUBLISHED`, `CANCELLED`). |
| `PATCH` | `/contents/:contentId/media-order` | Org / `CREATOR+` | Reordena `sortOrder` das mídias da versão atual (carrossel). |

### 2.7 Mídia e Biblioteca de Arquivos (`/media`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/media` | Org / `VIEWER+` | Biblioteca de arquivos da organização (filtros: `clientId`, `kind`, `contentId`, `search`). |
| `POST` | `/media/presign` | Org / `CREATOR+` | Valida MIME, tamanho e cota de storage; cria `MediaAsset` (`PENDING`) e retorna URL assinada de upload. |
| `POST` | `/media/:assetId/confirm` | Org / `CREATOR+` | Confirma upload no Storage, marca `READY`, atualiza `storageUsedBytes` e retorna `signedReadUrl`. |
| `GET` | `/media/:assetId/url` | Org / `VIEWER+` | Gera URL assinada temporária de leitura/download. |
| `DELETE` | `/media/:assetId` | Org / `MANAGER+` | Remove arquivo do Storage e marca `DELETED`, abatendo `storageUsedBytes`. |

### 2.8 Comentários (`/contents/:contentId/comments`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/contents/:contentId/comments` | Org / `VIEWER+` | Lista comentários (internos e externos), filtráveis por `contentVersionId` e `type`. |
| `POST` | `/contents/:contentId/comments` | Org / `CREATOR+` | Cria comentário interno (`INTERNAL`) ou resposta visível ao cliente (`EXTERNAL`). |

### 2.9 Solicitações de Aprovação e Links Externos (`/approvals` e `/share-links`)
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/approvals` | Org / `VIEWER+` | Central de aprovações (filtros: `status`, `clientId`, `overdueOnly`). |
| `POST` | `/contents/:contentId/send-for-approval` | Org / `MANAGER+` | Trava versão atual, cria `ApprovalRequest` (`PENDING`), muda status para `AWAITING_APPROVAL` e opcionalmente cria/retorna `ShareLink`. |
| `GET` | `/share-links` | Org / `VIEWER+` | Lista links de compartilhamento ativos/expirados/revogados. |
| `POST` | `/share-links` | Org / `MANAGER+` | Gera link seguro (`scope: CONTENT \| CONTENT_PLAN`, `expiresAt`). Retorna o token em texto plano **uma única vez**. |
| `POST` | `/share-links/:shareLinkId/revoke` | Org / `MANAGER+` | Revoga link imediatamente (`revokedAt = now()`). |

### 2.10 Portal Externo do Cliente (`/public/portal/:token`)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/public/portal/:token` | ShareLink | Retorna dados públicos do cliente (nome, logo), conteúdo(s) no escopo do link, versões disponibilizadas, mídias (signed URLs) e comentários **não internos**. |
| `POST` | `/public/portal/:token/contents/:contentId/approve` | ShareLink | Aprova uma `contentVersionId` específica (exige `approverName`, opcional `approverEmail` e `feedback`). |
| `POST` | `/public/portal/:token/contents/:contentId/request-changes` | ShareLink | Solicita alterações para uma `contentVersionId` específica (exige `approverName` e `feedback` obrigatório). |
| `POST` | `/public/portal/:token/contents/:contentId/comments` | ShareLink | Adiciona comentário externo (`EXTERNAL`) vinculado à versão. |

### 2.11 Dashboard, Prévia de Feed, Notificações, Atividades e Planos
| Método | Endpoint | Auth / Role | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/dashboard/summary` | Org / `VIEWER+` | Contadores reais (clientes ativos, em produção, aguardando aprovação, aprovados, alterações solicitadas, atrasadas), próximas entregas, próximas publicações e atividades recentes. Filtros: `clientId`, `from`, `to`. |
| `GET` | `/feed-preview/:clientId` | Org / `VIEWER+` | Lista ordenada de conteúdos do Instagram do cliente para renderização em grid 3xN com mídias assinadas e legendas. |
| `GET` | `/notifications` | Org / `VIEWER+` | Lista notificações do usuário na organização + contador `unreadCount`. |
| `PATCH` | `/notifications/:id/read` | Org / `VIEWER+` | Marca notificação como lida. |
| `POST` | `/notifications/read-all` | Org / `VIEWER+` | Marca todas as notificações do usuário na organização como lidas. |
| `GET` | `/activity-logs` | Org / `VIEWER+` | Histórico de auditoria (filtros: `entityType`, `entityId`, `actorProfileId`). |
| `GET` | `/plans` | JWT | Lista planos disponíveis na plataforma. |
| `GET` | `/subscription` | Org / `VIEWER+` | Retorna assinatura atual e métricas de consumo (clientes, membros, armazenamento). |

---

## 3. Máquina de Estados de Aprovação (`ApprovalStatus`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> IN_PRODUCTION
    DRAFT --> AWAITING_APPROVAL
    DRAFT --> ARCHIVED

    IN_PRODUCTION --> INTERNAL_REVIEW
    IN_PRODUCTION --> AWAITING_APPROVAL
    IN_PRODUCTION --> DRAFT
    IN_PRODUCTION --> ARCHIVED

    INTERNAL_REVIEW --> IN_PRODUCTION
    INTERNAL_REVIEW --> AWAITING_APPROVAL
    INTERNAL_REVIEW --> ARCHIVED

    AWAITING_APPROVAL --> APPROVED
    AWAITING_APPROVAL --> CHANGES_REQUESTED
    AWAITING_APPROVAL --> IN_PRODUCTION
    AWAITING_APPROVAL --> ARCHIVED

    CHANGES_REQUESTED --> IN_PRODUCTION
    CHANGES_REQUESTED --> AWAITING_APPROVAL
    CHANGES_REQUESTED --> ARCHIVED

    APPROVED --> IN_PRODUCTION : Nova versão criada
    APPROVED --> ARCHIVED

    ARCHIVED --> DRAFT : Restaurar
```

**Regras críticas da máquina de estados:**
1. Transicionar para `AWAITING_APPROVAL` exige que o conteúdo possua ao menos texto (legenda/descrição) ou uma mídia `READY` vinculada à versão atual.
2. Transicionar para `APPROVED` ou `CHANGES_REQUESTED` exige um `ApprovalRequest` `PENDING` correspondente à `currentVersionId`.
3. Editar um conteúdo em estado `APPROVED` não altera a versão aprovada; cria uma nova `ContentVersion` (`versionNumber + 1`) e transiciona o conteúdo para `IN_PRODUCTION`.
