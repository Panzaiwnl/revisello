-- =============================================================================
-- Revisello — Configuração Específica do Supabase (Fora das Migrations Prisma)
-- Execute manualmente no SQL Editor do Supabase após aplicar as migrations Prisma.
-- =============================================================================

-- 1. Inserir planos iniciais padrão (idempotente)
INSERT INTO public."Plan" (
  "id",
  "code",
  "name",
  "description",
  "priceMonthlyCents",
  "maxClients",
  "maxMembers",
  "maxStorageBytes",
  "features",
  "isActive",
  "createdAt",
  "updatedAt"
)
VALUES
  (
    gen_random_uuid(),
    'FREE',
    'Gratuito (MVP)',
    'Ideal para freelancers validando o fluxo de aprovação criativa.',
    0,
    3,
    2,
    524288000,
    '{"feedPreview": true, "portalApproval": true, "versionHistory": true}'::jsonb,
    true,
    now(),
    now()
  ),
  (
    gen_random_uuid(),
    'STARTER',
    'Starter',
    'Para social medias e pequenas operações em crescimento.',
    7900,
    10,
    5,
    5368709120,
    '{"feedPreview": true, "portalApproval": true, "versionHistory": true}'::jsonb,
    true,
    now(),
    now()
  ),
  (
    gen_random_uuid(),
    'AGENCY',
    'Agency',
    'Para agências de marketing com múltiplos clientes e equipes.',
    19900,
    40,
    20,
    53687091200,
    '{"feedPreview": true, "portalApproval": true, "versionHistory": true}'::jsonb,
    true,
    now(),
    now()
  )
ON CONFLICT ("code") DO NOTHING;

-- 2. Criar bucket privado de mídias (se ainda não existir)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  false,
  157286400, -- 150 MB
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- 2. Habilitar Row Level Security (RLS) nas tabelas de negócio como defesa em profundidade.
-- Sem políticas permissivas para `anon` e `authenticated`, todo acesso direto via PostgREST
-- é bloqueado por padrão (deny-all). O acesso de negócio ocorre exclusivamente pela API NestJS.
DO $$
DECLARE
  tbl text;
  business_tables text[] := ARRAY[
    'Profile',
    'Organization',
    'OrganizationMember',
    'Invitation',
    'Client',
    'ContentPlan',
    'Content',
    'ContentVersion',
    'MediaAsset',
    'Comment',
    'ApprovalRequest',
    'ApprovalDecision',
    'ShareLink',
    'Notification',
    'ActivityLog',
    'Plan',
    'Subscription'
  ];
BEGIN
  FOREACH tbl IN ARRAY business_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    END IF;
  END LOOP;
END $$;
