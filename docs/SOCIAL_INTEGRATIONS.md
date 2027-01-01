# Integrações com Redes Sociais — Revisello (v2)

Documentação oficial de arquitetura, APIs suportadas, requisitos de mídia, segurança OAuth 2.0, agendamento e configuração nos portais de desenvolvedores.

---

## 1. APIs Oficiais Suportadas

O Revisello utiliza **exclusivamente APIs oficiais** das plataformas (proibido scraping, automação de navegador ou APIs não oficiais).

### 1.1. Instagram Platform (Meta)
- **Documentação oficial:** https://developers.facebook.com/docs/instagram-platform/
- **Contas elegíveis:** Contas Profissionais (**Business** e **Creator**). Contas pessoais não são suportadas pela API oficial.
- **Escopos OAuth:**
  - Instagram Login / Meta Business: `instagram_business_basic`, `instagram_business_content_publish`
  - Via Facebook Login (contas IG vinculadas a uma Página do Facebook): `pages_show_list`, `pages_read_engagement`, `instagram_basic`, `instagram_content_publish` *(nota: Meta migra novos apps para os escopos `instagram_business_*`)*.
- **Formatos suportados:**
  - **Imagem única:** JPEG/PNG, máx. 8 MB, proporção entre 4:5 e 1.91:1.
  - **Carrossel:** 2 a 10 itens (imagens e/ou vídeos; Reels não podem ser aninhados em carrosséis; legenda apenas no container pai).
  - **Reels:** MP4/MOV (H.264/HEVC), proporção 9:16 recomendada, duração entre 3s e 15 min, máx. 100 MB (no limite da plataforma/storage).
  - **Stories:** Imagem ou vídeo vertical (9:16), expira em 24h; stickers interativos nativos (enquetes/links) não possuem suporte completo via API.
  - **Legenda:** até 2.200 caracteres e até 30 hashtags.
- **Fluxo de publicação:** 2 etapas — `POST /{ig-user-id}/media` (usando URL assinada temporária do Supabase Storage) → polling `GET /{container-id}?fields=status_code` até `FINISHED` → `POST /{ig-user-id}/media_publish`.
- **Limites e custos:** Gratuito. Limite dinâmico de 50–100 publicações/24h por conta profissional (consultável via `GET /{ig-user-id}/content_publishing_limit`) e máx. 400 containers/24h.

### 1.2. Facebook Graph API (Pages)
- **Documentação oficial:** https://developers.facebook.com/docs/graph-api/
- **Contas elegíveis:** Páginas do Facebook administradas pelo usuário autenticado (perfis pessoais não são suportados para publicação via API).
- **Escopos OAuth:** `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`.
- **Formatos suportados:**
  - **Texto / Link:** `POST /{page-id}/feed` (`message`, até 63.206 caracteres).
  - **Imagem:** `POST /{page-id}/photos` (`url`, `caption`, JPEG/PNG/WEBP/GIF, máx. 10 MB).
  - **Múltiplas imagens:** upload com `published=false` + `POST /{page-id}/feed` com `attached_media`.
  - **Vídeo:** `POST /{page-id}/videos` (`file_url`, `description`, MP4/MOV).
- **Tokens:** Troca User Token → Long-Lived User Token (~60 dias) → Page Access Token via `GET /me/accounts`.
- **Limites e custos:** Gratuito. Sujeito a rate limits padrão da Graph API (headers `X-Business-Use-Case-Usage` / `X-App-Usage`).

### 1.3. LinkedIn Posts API (Community Management API)
- **Documentação oficial:** https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- **Contas elegíveis:**
  - Perfis pessoais (`urn:li:person:{id}`) via produto **Share on LinkedIn** (self-serve).
  - Páginas empresariais (`urn:li:organization:{id}`) via **Community Management API** (requer aprovação e papel `ADMINISTRATOR` ou `CONTENT_ADMIN` na página).
- **Escopos OAuth:**
  - Perfil pessoal: `openid`, `profile`, `w_member_social`.
  - Páginas empresariais: `w_organization_social`, `r_organization_social`, `rw_organization_admin`.
- **Formatos suportados:**
  - **Texto:** `POST /rest/posts` (até 3.000 caracteres, header obrigatório `LinkedIn-Version: YYYYMM` e `X-Restli-Protocol-Version: 2.0.0`).
  - **Imagem:** `POST /rest/images?action=initializeUpload` → `PUT <uploadUrl>` → `POST /rest/posts` com `content.media.id`.
  - **Vídeo:** `POST /rest/videos?action=initializeUpload` → upload de chunks → `POST /rest/videos?action=finalizeUpload` → `POST /rest/posts`.
  - **Documento (PDF/PPT/DOC):** `POST /rest/documents?action=initializeUpload` → `PUT <uploadUrl>` → `POST /rest/posts` (até 100 MB e 300 páginas).
- **Limites e custos:** Gratuito. Access token válido por ~60 dias; refresh tokens disponíveis apenas para apps com permissão específica no programa parceiro/Community Management.

### 1.4. Provedores Futuros (Arquitetura Preparada)
O enum `SocialProvider` e o `SocialProviderRegistry` já contemplam expansão sem alteração no núcleo de publicação para:
- **TikTok:** https://developers.tiktok.com/
- **Pinterest:** https://developers.pinterest.com/
- **Threads:** https://developers.facebook.com/docs/threads/
- **YouTube:** https://developers.google.com/youtube/v3
- **Google Business Profile:** https://developers.google.com/my-business/
- **X:** https://docs.x.com/

---

## 2. Configuração nos Portais de Desenvolvedores

### 2.1. Portal Meta for Developers (Instagram + Facebook)
1. Acesse https://developers.facebook.com/ e crie um App do tipo **Business**.
2. Adicione os produtos **Facebook Login for Business** e **Instagram API**.
3. Em **Configurações do App → Básico**, copie **App ID** (`META_APP_ID`) e **App Secret** (`META_APP_SECRET`).
4. Em **Facebook Login → Configurações → URIs de redirecionamento OAuth válidos**, adicione:
   - Produção:
     - `https://revisello-api.vercel.app/api/v1/social-integrations/callback/facebook`
     - `https://revisello-api.vercel.app/api/v1/social-integrations/callback/instagram`
   - Desenvolvimento local:
     - `http://localhost:3000/api/v1/social-integrations/callback/facebook`
     - `http://localhost:3000/api/v1/social-integrations/callback/instagram`
5. **Ambiente de Desenvolvimento vs Produção Comercial:**
   - Em **Modo Desenvolvimento**, apenas administradores, desenvolvedores e testadores adicionados no painel do App conseguem conectar suas próprias Páginas e Contas Profissionais do Instagram — sem necessidade de App Review.
   - Para disponibilizar comercialmente para clientes externos (**Modo Live**):
     - Conclua a **Verificação Empresarial (Business Verification)** no Meta Business Suite (CNPJ/documentação legal + verificação de domínio).
     - Submeta o **App Review** para `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_business_basic` e `instagram_business_content_publish`, anexando descrição do caso de uso e **screencast** demonstrando o fluxo completo de login OAuth, seleção da conta e publicação no Revisello.
     - Informe no painel as páginas públicas do Revisello (configure antes `VITE_PRIVACY_EMAIL` no projeto web; sem ele, as páginas não mostram um canal de contato):
       - Política de Privacidade: `https://revisello.vercel.app/privacy`
       - Instruções de exclusão de dados: `https://revisello.vercel.app/data-deletion`
     - Os pedidos de exclusão recebidos por e-mail são atendidos manualmente; não há exclusão automática de conta, cliente ou organização.

### 2.2. Portal LinkedIn Developers
1. Acesse https://developer.linkedin.com/ e crie um App associado à Company Page da Revisello (um Super Admin da página precisa aprovar a vinculação).
2. Na aba **Auth**, copie **Client ID** (`LINKEDIN_CLIENT_ID`) e **Client Secret** (`LINKEDIN_CLIENT_SECRET`).
3. Em **Authorized redirect URLs for your app**, adicione:
   - Produção: `https://revisello-api.vercel.app/api/v1/social-integrations/callback/linkedin`
   - Local: `http://localhost:3000/api/v1/social-integrations/callback/linkedin`
4. Na aba **Products**:
   - Solicite **Share on LinkedIn** e **Sign In with LinkedIn using OpenID Connect** (aprovação imediata/self-serve para publicação em perfis pessoais).
   - Solicite **Community Management API** para gerenciar e publicar em **Páginas Empresariais** e usar Documents/Videos API (exige e-mail corporativo, razão social, site e política de privacidade):
     - **Development Tier:** volume limitado de chamadas para desenvolvimento e testes internos.
     - **Standard Tier:** acesso comercial completo; requer envio de screencast comprovando a implementação dos casos de uso aprovados.

---

## 3. Variáveis de Ambiente

```env
# Segurança de Tokens & Callbacks OAuth
APP_WEB_URL="https://revisello.vercel.app"
API_PUBLIC_URL="https://revisello-api.vercel.app"
SOCIAL_TOKEN_ENCRYPTION_KEY="<64-hex-chars-32-bytes>"
PUBLISHING_CRON_SECRET="<strong-random-secret>"

# Meta (Instagram + Facebook)
META_APP_ID=""
META_APP_SECRET=""
META_GRAPH_API_VERSION="v21.0"

# LinkedIn
LINKEDIN_CLIENT_ID=""
LINKEDIN_CLIENT_SECRET=""
LINKEDIN_API_VERSION="202501"
```

Gere `SOCIAL_TOKEN_ENCRYPTION_KEY` com:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 4. Agendamento Confiável (PostgreSQL + Supabase Cron / Vercel Cron)

Sem uso de Redis ou BullMQ, o agendamento utiliza:
1. **Persistência e Lock Atômico no PostgreSQL:** `Publication` armazena `scheduledAt` (UTC), `timezone`, `status`, `lockedAt`, `nextRetryAt` e `idempotencyKey`. O processador utiliza `SELECT ... FOR UPDATE SKIP LOCKED` para impedir execuções duplicadas mesmo sob execuções concorrentes.
2. **Disparo Periódico:** o endpoint `POST /api/v1/internal/publishing/process-due` (autenticado via `Authorization: Bearer <PUBLISHING_CRON_SECRET>`) pode ser acionado a cada minuto via **Supabase Cron (`pg_cron` + `pg_net`)** ou **Vercel Cron**:

```sql
-- Exemplo no Supabase SQL Editor (extensões pg_cron e pg_net habilitadas)
select cron.schedule(
  'revisello-process-due-publications',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://revisello-api.vercel.app/api/v1/internal/publishing/process-due',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer SEU_PUBLISHING_CRON_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

> **Atenção:** Até a aprovação do App Review (Meta) e Community Management API (LinkedIn), a publicação real em produção fica restrita a contas de teste/administradores do App. Todos os fluxos possuem cobertura completa de testes automatizados com mocks.
