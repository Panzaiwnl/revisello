import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_PLANS = [
  {
    code: 'FREE',
    name: 'Gratuito (MVP)',
    description: 'Ideal para freelancers validando o fluxo de aprovação criativa.',
    priceMonthlyCents: 0,
    maxClients: 3,
    maxMembers: 2,
    maxStorageBytes: BigInt(500 * 1024 * 1024), // 500 MB
    features: {
      feedPreview: true,
      portalApproval: true,
      versionHistory: true,
    },
  },
  {
    code: 'STARTER',
    name: 'Starter',
    description: 'Para social medias e pequenas operações em crescimento.',
    priceMonthlyCents: 7900,
    maxClients: 10,
    maxMembers: 5,
    maxStorageBytes: BigInt(5 * 1024 * 1024 * 1024), // 5 GB
    features: {
      feedPreview: true,
      portalApproval: true,
      versionHistory: true,
    },
  },
  {
    code: 'AGENCY',
    name: 'Agency',
    description: 'Para agências de marketing com múltiplos clientes e equipes.',
    priceMonthlyCents: 19900,
    maxClients: 40,
    maxMembers: 20,
    maxStorageBytes: BigInt(50 * 1024 * 1024 * 1024), // 50 GB
    features: {
      feedPreview: true,
      portalApproval: true,
      versionHistory: true,
    },
  },
];

async function main() {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({
      where: { code: plan.code },
      update: {
        name: plan.name,
        description: plan.description,
        priceMonthlyCents: plan.priceMonthlyCents,
        maxClients: plan.maxClients,
        maxMembers: plan.maxMembers,
        maxStorageBytes: plan.maxStorageBytes,
        features: plan.features,
        isActive: true,
      },
      create: plan,
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error('Erro ao executar seed de planos:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
