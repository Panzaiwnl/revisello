# PRD — Revisello (SaaS de Gestão Criativa e Aprovação de Conteúdo)

> **Status:** Rascunho v1.0 (Spec-Driven Development)  
> **Nome do produto:** Revisello *(confirmado pelo stakeholder)*  
> **Idioma inicial da interface:** Português Brasileiro (`pt-BR`), estruturado para internacionalização (i18n) futura.

---

## 1. Visão do Produto e Problema

Agências de marketing digital, social medias, designers freelancers e equipes de produção de conteúdo frequentemente operam com processos fragmentados entre WhatsApp, e-mail, planilhas, Google Drive e ferramentas de chat. Essa descentralização gera:

- Perda de histórico de aprovações e de qual versão foi efetivamente aprovada.
- Retrabalho por feedbacks ambíguos ou espalhados em áudios e mensagens soltas.
- Falta de visibilidade sobre gargalos de aprovação, entregas atrasadas e calendário editorial.
- Experiência pouco profissional para o cliente final.

**Proposta de valor do Revisello:** Centralizar o ciclo operacional criativo — do planejamento editorial à produção, versionamento, revisão interna e aprovação externa em 1 clique pelo cliente (sem necessidade de cadastro) — em uma plataforma multi-tenant moderna, minimalista e orientada a fluxo.

---

## 2. Análise de Referências de Mercado

Baseado na análise funcional das referências **Pode Postar** (`use.podepostarapp.com`) e **AprovaPost** (`aprovapost.com.br`):

| Dimensão | Padrão de Mercado Observado | Direcionamento no Revisello (MVP v1) |
| :--- | :--- | :--- |
| **Aprovação externa** | Link seguro sem login para o cliente visualizar, comentar, aprovar ou solicitar ajustes em 1 clique. | **Essencial (MVP):** Portal externo responsivo (mobile-first), token criptográfico, expiração, revogação, escopo por conteúdo ou planejamento, histórico de versões e registro de identidade do aprovador. |
| **Calendário editorial** | Visões mensal/semanal com códigos de cor por status e filtros por cliente/plataforma. | **Essencial (MVP):** Calendário mensal, semanal e lista com filtros avançados (cliente, responsável, plataforma, tipo, status, período). |
| **Prévia do feed** | Grade visual simulando o feed do Instagram antes da publicação. | **Essencial (MVP):** Simulação em grid (3 colunas) para Instagram baseada nos conteúdos cadastrados na plataforma, sem integração com API externa. |
| **Versionamento e histórico** | Controle de ajustes por peça para evitar retrabalho. | **Diferencial estruturado (MVP):** Versionamento explícito (`ContentVersion`) vinculado às aprovações; editar item aprovado gera nova versão e invalida aprovação anterior. |
| **Agendamento / Publicação automática** | Integração com APIs oficiais (Instagram, Facebook, TikTok, LinkedIn). | **Fora do escopo v1:** Status de publicação separado do status de aprovação, gerenciado manualmente no MVP para futura automação. |
| **Monetização** | Planos mensais/anuais escalando por nº de clientes, membros e recursos. | **Preparado no MVP:** Estrutura de `Plan` e `Subscription` com enforcement de limites no backend, atribuição administrativa, sem gateway de pagamento na v1. |

---

## 3. Personas e Públicos-Alvo

1. **Dono de Agência / Gestor (`OWNER` / `ADMIN`):** Cria a organização, configura equipe, gerencia clientes, acompanha dashboard operacional, aprovações atrasadas e limites do plano.
2. **Coordenador / Social Media (`MANAGER`):** Planeja calendários editoriais, atribui demandas, revisa conteúdos internamente, envia links de aprovação e acompanha feedbacks de clientes.
3. **Designer / Redator / Criador (`CREATOR`):** Produz textos e mídias, sobe novas versões após solicitações de alteração e interage em comentários internos.
4. **Observador Interno (`VIEWER`):** Consulta calendários, dashboard e materiais sem permissão de edição.
5. **Cliente Externo (Aprovador sem conta):** Acessa materiais via link seguro (prioritariamente no celular), visualiza imagens/carrosséis/vídeos/legendas, comenta, solicita alterações ou aprova versões.

---

## 4. Requisitos Funcionais (RF)

### RF01 — Identidade, Autenticação e Organizações (Multi-tenancy)
- **RF01.1:** Cadastro, login, logout, recuperação de senha, verificação de e-mail e gestão de sessão via Supabase Auth.
- **RF01.2:** Um usuário pode criar e participar de múltiplas organizações (`Organization`), alternando o contexto ativo via seletor de organização.
- **RF01.3:** Isolamento estrito por `organizationId` em todas as operações de negócio.
- **RF01.4:** Fluxo de onboarding pós-cadastro para criação da primeira organização (ou aceite de convite pendente).

### RF02 — Gestão de Equipe e Permissões (RBAC)
- **RF02.1:** Convite de membros por e-mail com papel pré-definido (`OWNER`, `ADMIN`, `MANAGER`, `CREATOR`, `VIEWER`) e expiração do convite.
- **RF02.2:** Edição de papéis, remoção de membros e consulta de atividades dos membros.
- **RF02.3:** Atribuição de responsável (`assigneeId`) a conteúdos.
- **RF02.4:** Garantia de que toda organização mantenha pelo menos um `OWNER` ativo.

### RF03 — Gestão de Clientes
- **RF03.1:** CRUD completo e arquivamento (soft-archive) de clientes.
- **RF03.2:** Campos: nome, empresa, logo, e-mail, telefone, segmento, redes sociais (JSON estruturado), identidade visual (paleta/fontes/referências), observações, status (`ACTIVE`, `ARCHIVED`) e data de cadastro.
- **RF03.3:** Área dedicada do cliente contendo seus planejamentos, conteúdos, arquivos, comentários e aprovações.

### RF04 — Planejamento Editorial
- **RF04.1:** Criação de planejamentos (`ContentPlan`) por cliente e período (ex: "Março 2026 — Lançamento").
- **RF04.2:** Visualizações: Calendário Mensal, Calendário Semanal e Lista.
- **RF04.3:** Filtros combináveis por cliente, responsável, plataforma, tipo de conteúdo, status de aprovação e período.

### RF05 — Gestão de Conteúdos e Versionamento
- **RF05.1:** Criação e edição de conteúdos com título, descrição, legenda, hashtags, tipo (`IMAGE`, `CAROUSEL`, `VIDEO`, `REELS`, `STORIES`, `TEXT`, `BANNER`, `GENERIC`), plataforma de destino (`INSTAGRAM`, `FACEBOOK`, `LINKEDIN`, `TIKTOK`, `YOUTUBE`, `OTHER`), data prevista de publicação, responsável, arquivos e status.
- **RF05.2:** Suporte a conteúdos somente texto, somente visual ou completos (texto + mídia).
- **RF05.3:** Versionamento explícito (`ContentVersion`): cada envio para aprovação ou alteração após aprovação/solicitação de ajuste registra um snapshot imutável (legenda, hashtags, descrição e lista ordenada de mídias daquela versão).
- **RF05.4:** Separação explícita entre `approvalStatus` e `publicationStatus`.

### RF06 — Workflow de Aprovação (Máquina de Estados)
- **RF06.1:** Estados de aprovação: `DRAFT`, `IN_PRODUCTION`, `INTERNAL_REVIEW`, `AWAITING_APPROVAL`, `CHANGES_REQUESTED`, `APPROVED`, `ARCHIVED`.
- **RF06.2:** Transições controladas por máquina de estados no backend; transições inválidas retornam erro explícito (`422 Unprocessable Entity`).
- **RF06.3:** Aprovação sempre vinculada à versão específica (`contentVersionId`).
- **RF06.4:** Qualquer edição de conteúdo/mídia em um item `APPROVED` exige criação de nova versão e retorna o status para `IN_PRODUCTION`, exigindo nova aprovação.

### RF07 — Portal de Aprovação do Cliente (Links Externos)
- **RF07.1:** Geração de links seguros (`ShareLink`) por conteúdo individual ou por planejamento completo, sempre restritos a uma organização e um cliente.
- **RF07.2:** Expiração configurável e revogação imediata pela equipe.
- **RF07.3:** Interface mobile-first permitindo: visualizar imagens, navegar em carrosséis, reproduzir vídeos, ler legendas/hashtags, aprovar, solicitar alterações, comentar e consultar versões disponibilizadas.
- **RF07.4:** Registro obrigatório de nome (e opcionalmente e-mail) do aprovador, data/hora, versão decidida e metadados de auditoria.
- **RF07.5:** Isolamento absoluto: o portal nunca exibe comentários internos, dados de outros clientes ou acesso ao dashboard.

### RF08 — Armazenamento e Biblioteca de Arquivos
- **RF08.1:** Upload de imagens, vídeos e documentos (incluindo múltiplos arquivos e ordenação para carrosséis) exclusivamente via Supabase Storage em buckets privados.
- **RF08.2:** Upload direto autorizado via URLs assinadas geradas pelo backend NestJS.
- **RF08.3:** Validação de MIME type, extensão e tamanho máximo por tipo de arquivo, além de verificação de cota de armazenamento do plano da organização.
- **RF08.4:** Leitura via URLs assinadas com expiração curta e exclusão segura (storage + metadados).
- **RF08.5:** Biblioteca de arquivos por organização/cliente para consulta e reaproveitamento/auditoria.

### RF09 — Comentários e Histórico de Atividades
- **RF09.1:** Comentários associados a conteúdo e versão, classificados em: `INTERNAL` (equipe), `EXTERNAL` (cliente), `CHANGE_REQUEST` (solicitação de alteração) e `APPROVAL_NOTE` (nota de aprovação).
- **RF09.2:** Histórico cronológico (`ActivityLog`) registrando autor (usuário interno ou aprovador externo), data/hora, ação, versão relacionada e transição de status.

### RF10 — Dashboard Operacional
- **RF10.1:** Métricas reais da API: clientes ativos, conteúdos em produção, aguardando aprovação, aprovados, com alterações solicitadas e aprovações atrasadas.
- **RF10.2:** Listas de próximas entregas, próximas publicações previstas e atividades recentes.
- **RF10.3:** Filtros por período e cliente.

### RF11 — Prévia do Feed (Instagram)
- **RF11.1:** Visualização em grade (3 colunas) dos conteúdos planejados para Instagram por cliente.
- **RF11.2:** Abertura individual do card com prévia de imagem, navegação de carrossel, capa de vídeo/reels e legenda completa.

### RF12 — Notificações Internas
- **RF12.1:** Central de notificações in-app (listagem, contador de não lidas, marcar como lida / todas como lidas).
- **RF12.2:** Eventos iniciais: conteúdo enviado para aprovação, aprovado, alteração solicitada, novo comentário, novo membro convidado e entrega próxima do prazo.
- **RF12.3:** Arquitetura orientada a eventos/serviço desacoplado pronta para canais futuros (e-mail, WhatsApp, push, webhooks).

### RF13 — Planos e Assinaturas (Limites)
- **RF13.1:** Definição de planos (`Plan`) com limites: `maxClients`, `maxMembers`, `maxStorageBytes` e `features` (JSON).
- **RF13.2:** Assinatura ativa (`Subscription`) por organização, atribuída administrativamente/seed na v1.
- **RF13.3:** Verificação obrigatória de limites no backend ao criar clientes, convidar membros e autorizar uploads.

---

## 5. Requisitos Não Funcionais (RNF)

- **RNF01 — Segurança:** Multi-tenancy verificado no servidor, validação de entrada (DTOs/Zod), rate limiting, CORS restritivo, URLs assinadas, hash de tokens de compartilhamento, logs de auditoria e testes dedicados de isolamento entre tenants.
- **RNF02 — Usabilidade e UI:** Design system original com Tailwind CSS + shadcn/ui, tema claro e escuro, sidebar recolhível, feedback visual (toasts), skeletons de carregamento, estados vazios claros e portal externo mobile-first.
- **RNF03 — Manutenibilidade:** Monólito modular em TypeScript strict, SOLID sem overengineering, documentação OpenAPI/Swagger atualizada e cobertura de testes unitários, integração e E2E.
- **RNF04 — Performance:** Paginação obrigatória em listagens, uploads diretos para o Storage (sem trafegar binários pesados pela API), índices compostos iniciando por `organizationId`.
- **RNF05 — Restrições de Infraestrutura v1:** Sem Docker, Docker Compose, Kubernetes, Nginx, Redis, BullMQ ou microsserviços.

---

## 6. Escopo Negativo (Fora da v1)

Explicitamente excluídos desta versão (ver seção 22 dos requisitos):
- Agendamento/publicação automática e integração com APIs de redes sociais.
- Kanban de tarefas, comentários posicionados em coordenadas de imagem/timestamp de vídeo.
- Gestão financeira, CRM, relatórios de performance/analytics de redes sociais.
- IA generativa, agentes de IA, servidor MCP, integração WhatsApp, automações/webhooks, white-label completo, app mobile nativo e cobrança automatizada via gateway.

---

## 7. Cenário de Aceitação End-to-End do MVP

1. Usuário cria conta e faz login.
2. Cria uma organização (onboarding).
3. Cadastra um cliente.
4. Cria um planejamento editorial para o cliente.
5. Adiciona um conteúdo ao planejamento.
6. Faz upload de uma mídia (via URL assinada no Supabase Storage).
7. Envia para aprovação e gera um link externo seguro.
8. Cliente externo acessa o link (sem login) e solicita uma alteração com comentário.
9. Profissional visualiza o feedback, cria nova versão do conteúdo/mídia e reenvia para aprovação.
10. Cliente externo aprova a nova versão.
11. Dashboard reflete o status atualizado e atividades recentes.
12. Histórico de versões e decisões permanece íntegro e auditável.

---

## 8. Suposições, Ambiguidades e Decisões Pendentes

| ID | Tema | Ambiguidade / Suposição Documentada | Decisão Recomendada para MVP |
| :--- | :--- | :--- | :--- |
| **DEC-01** | Nome do produto | ~~Definir nome comercial.~~ | **Confirmado:** **Revisello**. |
| **DEC-02** | Escopo de `ShareLink` | O link pode compartilhar um único conteúdo ou um planejamento inteiro? | Suportar ambos (`scope: CONTENT \| PLAN`), com `clientId` obrigatório. |
| **DEC-03** | Notificação "Entrega próxima do prazo" | Sem BullMQ/Redis na v1, como disparar avisos de prazo? | Avaliar via rotina leve sob demanda (ao carregar dashboard/notificações com deduplicação diária) ou cron interno simples do NestJS (`@nestjs/schedule`), sem Redis. |
| **DEC-04** | Aprovação atrasada no Dashboard | Critério exato de "atrasada" não especificado. | Considerar atrasada quando `approvalStatus = AWAITING_APPROVAL` e (`approvalDueAt < now()` ou `scheduledAt < now()` ou mais de 48h sem resposta — configurável via `approvalDueAt` no `ApprovalRequest`). |
| **DEC-05** | E-mail de convite de membros | Sem serviço externo de e-mail obrigatório na v1, como o convidado aceita o convite? | Gerar link de convite copiável na UI + exibição automática de convites pendentes no login/onboarding para o e-mail correspondente (pronto para plugar SMTP/Resend futuramente). |
| **DEC-06** | Plano padrão no cadastro | Qual plano atribuir automaticamente ao criar uma nova organização? | Criar plano `FREE` (ou `STARTER_MVP`) via seed (ex: 3 clientes, 2 membros, 500 MB) atribuído automaticamente na criação da organização. |
| **DEC-07** | Identidade do aprovador externo | Exigir apenas nome ou nome + e-mail? | Exigir `approverName` (obrigatório) e `approverEmail` (opcional, recomendável). |
| **DEC-08** | Limite de tamanho de upload | Não foram definidos limites numéricos por tipo. | Adotar padrão: Imagens até 15 MB, Documentos até 25 MB, Vídeos até 150 MB (configurável via env). |
