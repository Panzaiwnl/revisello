# Revisello — Design System & Plano de Redesign ("Estúdio Editorial")

Este documento centraliza a identidade visual, os tokens de design, os padrões de componentes, a arquitetura de navegação e o plano faseado do redesign do **Revisello**.

---

## 1. Conceito Visual: Estúdio Editorial

O Revisello é um ambiente de trabalho criativo para agências, designers e social medias. A direção visual abandona o aspecto genérico de painel administrativo (azuis saturados, grades repetitivas de KPI cards, caixas redundantes) em favor de uma linguagem inspirada em **revistas contemporâneas, portfólios de direção de arte e ateliês digitais**:

- **Papel e tinta em vez de plástico digital:** fundo principal em linho quente (`#F2EFE8`), superfícies limpas (`#FFFFFF`) e tipografia em grafite profundo (`#242420`).
- **Hierarquia tipográfica expressiva:** títulos em **Space Grotesk** com tracking ajustado, corpo e controles em **DM Sans**, números com `tabular-nums`.
- **Assinatura de marca (`revisello.`):** wordmark tipográfico em caixa baixa com o ponto final em terracota (`#B94C37`), remetendo à precisão editorial e à revisão final.
- **Conteúdo como protagonista:** espaços respiráveis, divisórias sutis (`#E2DDD4`), uso comedido de contêineres e prioridade visual para o material criativo e as ações do dia.
- **Restrições estéticas rígidas:** sem gradientes genéricos, sem glassmorphism excessivo, sem sombras pesadas, sem textos decorativos redundantes.

---

## 2. Identidade Visual e Tokens

Todos os tokens são definidos como variáveis CSS em `apps/web/src/styles/globals.css` e expostos ao Tailwind em `apps/web/tailwind.config.ts`.

### 2.1 Paleta de Cores — Tema Claro (Papel Editorial)

| Token semântico | CSS Variable | Hex | HSL | Uso principal | Contraste |
| --- | --- | --- | --- | --- | --- |
| Background | `--background` | `#F2EFE8` | `42 29% 93%` | Canvas principal da aplicação | Base |
| Surface / Card | `--card` | `#FFFFFF` | `0 0% 100%` | Superfícies elevadas, formulários, painéis | Base |
| Surface Subtle | `--surface-subtle` | `#FAF8F4` | `40 33% 97%` | Sidebar, cabeçalhos secundários, estados sutis | — |
| Foreground | `--foreground` | `#242420` | `60 6% 13%` | Textos principais e títulos | 13.3:1 sobre `#F2EFE8` (AAA) |
| Muted Foreground | `--muted-foreground` | `#615E57` | `42 5% 36%` | Metadados, legendas, labels auxiliares | 5.6:1 sobre `#F2EFE8` (AA) |
| Primary | `--primary` | `#B94C37` | `10 54% 47%` | CTA principal, ponto do wordmark, destaque ativo | 5.1:1 com `#FFFFFF` (AA) |
| Primary Hover | `--primary-hover` | `#A63F30` | `8 55% 42%` | Estado hover de ações primárias | 6.1:1 com `#FFFFFF` (AA) |
| Secondary | `--secondary` | `#D9CCB7` | `37 31% 78%` | Superfícies de apoio, badges neutros, destaques suaves | 9.8:1 com `#242420` (AAA) |
| Accent | `--accent` | `#71836A` | `103 11% 46%` | Acento botânico, indicadores editoriais | Uso gráfico/badge; texto acessível via `#4E6048` |
| Border | `--border` | `#E2DDD4` | `39 20% 86%` | Linhas divisórias, contornos sutis | — |
| Success | `--success` | `#476347` | `120 16% 33%` | Aprovado, concluído, status saudável | 6.7:1 com `#FFFFFF` (AA) |
| Warning | `--warning` | `#9E6518` | `34 74% 36%` | Aguardando aprovação, prazos próximos | 5.1:1 com `#FFFFFF` (AA) |
| Destructive | `--destructive` | `#B03A2E` | `6 58% 43%` | Alterações urgentes, atrasos, ações destrutivas | 5.8:1 com `#FFFFFF` (AA) |

### 2.2 Paleta de Cores — Tema Escuro (Ateliê Noturno)

Mantém a temperatura quente da marca (carvão mineral e terracota luminosa), evitando cinzas azulados frios:

| Token semântico | Hex | HSL |
| --- | --- | --- |
| Background | `#171614` | `40 8% 8%` |
| Surface / Card | `#201F1C` | `45 6% 12%` |
| Surface Subtle | `#272521` | `40 8% 14%` |
| Foreground | `#F2EFE8` | `42 29% 93%` |
| Muted Foreground | `#A6A196` | `41 9% 62%` |
| Primary | `#D46650` | `10 61% 57%` |
| Primary Hover | `#DF7A66` | `10 66% 64%` |
| Secondary | `#34312B` | `40 9% 19%` |
| Accent | `#8CA084` | `103 13% 57%` |
| Border | `#33302A` | `40 9% 18%` |
| Success | `#6F946F` | `120 16% 51%` |

### 2.3 Tipografia

- **Display / Títulos:** `Space Grotesk` (`--font-display`, pesos 500, 600, 700), aplicada em `h1–h4`, KPIs numéricos de destaque e wordmark.
- **Interface / Corpo:** `DM Sans` (`--font-sans`, pesos 400, 500, 600, 700), aplicada em textos, formulários, navegação e metadados.
- **Escala Editorial:**
  - `display-lg`: `2.25rem` (36px) / leading `1.08` / tracking `-0.03em` (Auth, títulos de capa)
  - `display-md`: `1.75rem` (28px) / leading `1.15` / tracking `-0.025em` (Títulos de página)
  - `heading-sm`: `1.125rem` (18px) / leading `1.3` / tracking `-0.015em` (Seções)
  - `eyebrow`: `0.6875rem` (11px) / uppercase / tracking `0.12em` / peso `600` (Rótulos de seção editorial)
  - `body`: `0.875rem` (14px) / leading `1.55`
  - `caption`: `0.75rem` (12px) / leading `1.4`

### 2.4 Espaçamentos, Bordas, Elevações e Movimento

- **Bordas (`--radius`):** `0.5rem` (8px) como raio principal; `0.375rem` (6px) para botões/inputs; `0.75rem` (12px) para superfícies maiores. Aparência editorial firme e contida (sem arredondamentos excessivos de "bolha").
- **Elevações:**
  - `--shadow-xs`: `0 1px 2px rgba(36, 36, 32, 0.04)` (inputs e superfícies sutis)
  - `--shadow-sm`: `0 2px 8px -2px rgba(36, 36, 32, 0.06)` (popovers, dropdowns)
  - `--shadow-md`: `0 10px 28px -8px rgba(36, 36, 32, 0.10)` (modais e drawers)
- **Animações:** transições discretas de `150ms` a `220ms` com curva `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-editorial`).

---

## 3. Componentes Base Customizados (`src/components/ui`)

- **`Wordmark` (`src/components/brand/wordmark.tsx`):** assinatura tipográfica `revisello.` em Space Grotesk com ponto terracota e variante compacta (`r.`) para sidebar recolhida.
- **`Button`:** variantes `default` (terracota com hover `#A63F30`), `secondary` (areia `#D9CCB7`), `outline` (borda editorial limpa), `ghost`, `accent` (sálvia `#71836A`), `destructive` e `link`.
- **`Badge`:** variantes `default`, `secondary`, `outline`, `success`, `warning`, `accent`, `destructive`, com formato editorial contido (pill sutil ou tag retangular com indicador de ponto).
- **`Input` & `Label`:** superfícies limpas com foco em anel terracota discreto e espaçamento vertical confortável.
- **`Card`:** superfície editorial com borda `#E2DDD4`, sem sombras pesadas, usada apenas quando o agrupamento visual realmente ajuda — sem encaixotar toda informação da tela.
- **`Skeleton`:** componente de carregamento quente (`bg-secondary/45`) coerente com a paleta de papel.

---

## 4. Arquitetura de Layout e Navegação

### Sidebar Editorial (`AppShell`)

- **Topo:** Wordmark `revisello.` + controle discreto de recolher/expandir (desktop) e drawer responsivo (mobile).
- **Seletor de organização integrado:** posicionado logo abaixo da marca na sidebar, com acesso rápido para criar nova organização (`/onboarding`).
- **CTA destacado:** botão primário `Criar conteúdo` no topo da navegação (direciona para `/app/calendar?new=content`).
- **Grupos de navegação:**
  - **Estúdio:** Visão geral (`/app/dashboard`), Clientes (`/app/clients`), Planejamento (`/app/calendar`), Aprovações (`/app/approvals`), Prévia do feed (`/app/feed-preview`), Biblioteca (`/app/library`).
  - **Administração:** Equipe (`/app/team`), Assinatura (`/app/billing`), Configurações (`/app/settings`).
- **Rodapé da sidebar:** perfil do usuário autenticado, alternância de tema claro/escuro e ação de sair.
- **Topbar enxuta:** contexto editorial da seção atual + central de notificações (`NotificationsBell`), sem poluição administrativa.

---

## 5. Plano de Redesign Faseado

### Fase 1 — Fundação e Experiência Principal (Validação Inicial)
1. **Design System e Identidade Visual:** fontes (`Space Grotesk` + `DM Sans`), tokens claro/escuro, `docs/DESIGN_SYSTEM.md`, `Wordmark`, componentes `ui/*` e classes de status editoriais.
2. **Layout Principal e Sidebar:** `AppShell` responsivo com grupos *Estúdio* e *Administração*, seletor de organização integrado e CTA `Criar conteúdo`.
3. **Login, Cadastro e Fluxos de Auth:** `AuthLayout` dividido em duas áreas com fotografia editorial autoral de direção de arte + tipografia expressiva e formulários refinados (`LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `OnboardingPage`, `AcceptInvitePage`).
4. **Dashboard (Central Diária do Estúdio):**
   - Faixa de atenção prioritária (aprovações aguardando decisão, atrasadas e alterações solicitadas) + métricas operacionais assimétricas (sem fileira de cards idênticos).
   - Seção principal com materiais em andamento e miniaturas reais (`coverUrl` via `/contents`), próximas entregas, próximas publicações e acesso rápido aos clientes ativos.
   - Linha do tempo de atividades recentes integrada de forma limpa.
   - **Onboarding contextual** para organizações recém-criadas (sem clientes ou conteúdos), guiando os 3 passos reais: cadastrar primeiro cliente, criar conteúdo e solicitar aprovação.
   - Skeletons, estados vazios úteis e feedback de erro.

### Fase 2 — Telas de Operação Criativa (Após Validação Visual da Fase 1)
5. **Clientes (`/app/clients` e `/app/clients/:clientId`):** visualização em portfólio criativo com cards de marca, iniciais elegantes quando não há logo, status operacional, contadores e alternância para visualização em lista.
6. **Calendário Editorial (`/app/calendar`):** foco em miniaturas, rede social, horário, status de aprovação/publicação, filtros compactos, preservação das visões mensal/semanal/lista e painel lateral de inspeção rápida.
7. **Central de Aprovações e Portal Público (`/app/approvals`, `/app/contents/:contentId` e `/p/:token`):** palco amplo para revisão visual, painel lateral de comentários, versão ativa, histórico de revisões, legenda e ações claras de aprovação/ajustes.
8. **Prévia do Feed (`/app/feed-preview`):** galeria visual dedicada com foco no conteúdo e inspeção de detalhes.
9. **Biblioteca (`/app/library`):** galeria de materiais criativos em grade e lista com miniaturas, tipo, cliente, tamanho e ações, ocultando detalhes técnicos de infraestrutura.
10. **Equipe, Assinatura e Configurações (`/app/team`, `/app/billing`, `/app/settings`):** layouts funcionais, sóbrios e consistentes com o sistema editorial.

---

## 6. Melhorias Futuras Dependentes de Backend (Documentadas sem Simulação)

- **Miniaturas diretas no payload de `/dashboard/summary`:** hoje o resumo operacional retorna entregas e publicações sem `coverUrl`; na Fase 1 complementamos com a listagem real de `/contents` (que já expõe `coverUrl`) para exibir miniaturas reais sem alterar o backend. Futuramente, enriquecer `/dashboard/summary` com `coverUrl` reduzirá uma requisição.
- **Contagem de aprovações pendentes por cliente na listagem `/clients`:** o endpoint `GET /clients` retorna `_count.{contentPlans, contents, mediaAssets}`, mas ainda não retorna `pendingApprovals` por item da listagem (apenas no detalhe `GET /clients/:id`). Na Fase 2, exibiremos os dados reais disponíveis ou cruzaremos de forma leve, documentando a evolução ideal no backend.
