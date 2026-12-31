import { ConfigService } from '@nestjs/config';
import {
  ApprovalRequestStatus,
  ApprovalStatus,
  ClientStatus,
  ContentType,
  MediaAssetStatus,
  SocialPlatform,
} from '@revisello/shared';
import { PrismaService } from '../common/prisma/prisma.service';
import { EnvConfig } from '../config/env';
import { ApprovalsService } from '../modules/approvals/approvals.service';
import { ClientsService } from '../modules/clients/clients.service';
import { ContentPlansService } from '../modules/content-plans/content-plans.service';
import { ContentsService } from '../modules/contents/contents.service';
import { MediaService } from '../modules/media/media.service';
import { StorageService } from '../modules/media/storage.service';
import { PlansService } from '../modules/plans/plans.service';
import { PortalService } from '../modules/portal/portal.service';

/**
 * Cenário de aceitação E2E do MVP (12 passos — Seção 23 do PRD):
 * Fluxo completo desde criação de cliente -> planejamento -> conteúdo v1 -> upload de mídia ->
 * envio para aprovação -> solicitação de alteração pelo cliente -> criação da v2 -> reenvio ->
 * aprovação final da v2 -> validação do histórico de versões e decisões.
 */
describe('MVP 12-Step Acceptance Flow', () => {
  const ORG_ID = '11111111-1111-4111-8111-111111111111';
  const USER_ID = '22222222-2222-4222-8222-222222222222';

  it('executes full creative approval lifecycle from v1 change request to v2 final approval', async () => {
    // In-memory state simulating database persistence across services
    const state = {
      clients: new Map<string, Record<string, unknown>>(),
      plans: new Map<string, Record<string, unknown>>(),
      contents: new Map<string, Record<string, unknown>>(),
      versions: new Map<string, Record<string, unknown>>(),
      media: new Map<string, Record<string, unknown>>(),
      approvalRequests: new Map<string, Record<string, unknown>>(),
      decisions: new Map<string, Record<string, unknown>>(),
      shareLinks: new Map<string, Record<string, unknown>>(),
      comments: [] as Record<string, unknown>[],
      notifications: [] as Record<string, unknown>[],
      logs: [] as Record<string, unknown>[],
      storageUsedBytes: 0n,
    };

    const tx = {
      client: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: '33333333-3333-4333-8333-333333333333', ...data };
          state.clients.set(rec.id as string, rec);
          return Promise.resolve(rec);
        }),
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          const rec = state.clients.get(where.id);
          return Promise.resolve(rec && rec['organizationId'] === where.organizationId ? rec : null);
        }),
      },
      contentPlan: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: '44444444-4444-4444-8444-444444444444', ...data };
          state.plans.set(rec.id as string, rec);
          return Promise.resolve(rec);
        }),
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          const rec = state.plans.get(where.id);
          return Promise.resolve(rec && rec['organizationId'] === where.organizationId ? rec : null);
        }),
      },
      content: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const rec = { id: '55555555-5555-4555-8555-555555555555', ...data };
          state.contents.set(rec.id as string, rec);
          return Promise.resolve(rec);
        }),
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          const rec = state.contents.get(where.id);
          if (!rec || rec['organizationId'] !== where.organizationId) return Promise.resolve(null);
          const versions = Array.from(state.versions.values())
            .filter((v) => v['contentId'] === rec['id'])
            .sort((a, b) => (b['versionNumber'] as number) - (a['versionNumber'] as number))
            .map((v) => ({
              ...v,
              mediaAssets: Array.from(state.media.values()).filter(
                (m) => m['contentVersionId'] === v['id'] && m['status'] === MediaAssetStatus.READY,
              ),
            }));
          return Promise.resolve({ ...rec, versions });
        }),
        update: jest.fn(({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = state.contents.get(where.id)!;
          const next = { ...rec, ...data };
          state.contents.set(where.id, next);
          return Promise.resolve(next);
        }),
      },
      contentVersion: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const id =
            data['versionNumber'] === 1
              ? '66666666-6666-4666-8666-666666666661'
              : '66666666-6666-4666-8666-666666666662';
          const rec = { id, isLocked: false, ...data, createdAt: new Date() };
          state.versions.set(id, rec);
          return Promise.resolve(rec);
        }),
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          const rec = state.versions.get(where.id);
          return Promise.resolve(rec && rec['organizationId'] === where.organizationId ? rec : null);
        }),
        findMany: jest.fn(({ where }: { where: { contentId: string; organizationId: string } }) => {
          const list = Array.from(state.versions.values())
            .filter(
              (v) => v['contentId'] === where.contentId && v['organizationId'] === where.organizationId,
            )
            .sort((a, b) => (b['versionNumber'] as number) - (a['versionNumber'] as number))
            .map((v) => ({
              ...v,
              createdBy: { id: USER_ID, fullName: 'Ana' },
              mediaAssets: Array.from(state.media.values()).filter(
                (m) => m['contentVersionId'] === v['id'] && m['status'] === MediaAssetStatus.READY,
              ),
              approvalDecisions: Array.from(state.decisions.values()).filter(
                (d) => d['contentVersionId'] === v['id'],
              ),
            }));
          return Promise.resolve(list);
        }),
        update: jest.fn(({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = state.versions.get(where.id)!;
          const next = { ...rec, ...data };
          state.versions.set(where.id, next);
          return Promise.resolve(next);
        }),
      },
      mediaAsset: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          state.media.set(data['id'] as string, data);
          return Promise.resolve(data);
        }),
        findFirst: jest.fn(({ where }: { where: { id: string; organizationId: string } }) => {
          const rec = state.media.get(where.id);
          return Promise.resolve(rec && rec['organizationId'] === where.organizationId ? rec : null);
        }),
        update: jest.fn(({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = state.media.get(where.id)!;
          const next = { ...rec, ...data };
          state.media.set(where.id, next);
          return Promise.resolve(next);
        }),
      },
      organization: {
        update: jest.fn(({ data }: { data: { storageUsedBytes: { increment: bigint } } }) => {
          state.storageUsedBytes += data.storageUsedBytes.increment;
          return Promise.resolve({ id: ORG_ID, storageUsedBytes: state.storageUsedBytes });
        }),
      },
      approvalRequest: {
        updateMany: jest.fn(({ where, data }: { where: { contentId: string; status: string }; data: Record<string, unknown> }) => {
          for (const [id, req] of state.approvalRequests.entries()) {
            if (req['contentId'] === where.contentId && req['status'] === where.status) {
              state.approvalRequests.set(id, { ...req, ...data });
            }
          }
          return Promise.resolve({ count: 1 });
        }),
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const id = `ar-${state.approvalRequests.size + 1}`;
          const rec = { id, ...data };
          state.approvalRequests.set(id, rec);
          return Promise.resolve(rec);
        }),
        findFirst: jest.fn(
          ({
            where,
          }: {
            where: { contentId: string; contentVersionId: string; status: string };
          }) => {
            const found = Array.from(state.approvalRequests.values()).find(
              (r) =>
                r['contentId'] === where.contentId &&
                r['contentVersionId'] === where.contentVersionId &&
                r['status'] === where.status,
            );
            return Promise.resolve(found ?? null);
          },
        ),
        update: jest.fn(({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const rec = state.approvalRequests.get(where.id)!;
          const next = { ...rec, ...data };
          state.approvalRequests.set(where.id, next);
          return Promise.resolve(next);
        }),
      },
      approvalDecision: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const id = `dec-${state.decisions.size + 1}`;
          const rec = { id, decidedAt: new Date(), ...data };
          state.decisions.set(id, rec);
          return Promise.resolve(rec);
        }),
      },
      shareLink: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          const id = `sl-${state.shareLinks.size + 1}`;
          const rec = { id, revokedAt: null, ...data };
          state.shareLinks.set(data['tokenHash'] as string, rec);
          return Promise.resolve(rec);
        }),
        findUnique: jest.fn(({ where }: { where: { tokenHash: string } }) => {
          const rec = state.shareLinks.get(where.tokenHash);
          return Promise.resolve(rec ?? null);
        }),
      },
      comment: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          state.comments.push(data);
          return Promise.resolve(data);
        }),
      },
      notification: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          state.notifications.push(data);
          return Promise.resolve(data);
        }),
      },
      activityLog: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
          state.logs.push(data);
          return Promise.resolve(data);
        }),
      },
    };

    const prismaMock = {
      ...tx,
      $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaService;

    const plansMock = {
      assertCanAddClient: jest.fn().mockResolvedValue(undefined),
      assertCanUploadBytes: jest.fn().mockResolvedValue(undefined),
    } as unknown as PlansService;

    const storageMock = {
      getBucketName: jest.fn().mockReturnValue('media'),
      createSignedUploadUrl: jest
        .fn()
        .mockResolvedValue({ signedUrl: 'https://storage.signed/put', token: 't' }),
      createSignedReadUrl: jest.fn().mockResolvedValue('https://storage.signed/get'),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    } as unknown as StorageService;

    const configMock = {
      get: jest.fn(() => 15 * 1024 * 1024),
    } as unknown as ConfigService<EnvConfig, true>;

    const clientsService = new ClientsService(prismaMock, plansMock);
    const contentPlansService = new ContentPlansService(prismaMock);
    const contentsService = new ContentsService(prismaMock, storageMock);
    const mediaService = new MediaService(prismaMock, configMock, plansMock, storageMock);
    const approvalsService = new ApprovalsService(prismaMock);
    const portalService = new PortalService(prismaMock, storageMock);

    // 3. Cadastra cliente
    const client = await clientsService.create(ORG_ID, USER_ID, {
      name: 'Café Aurora',
      segment: 'Gastronomia',
    });
    expect(client.status).toBe(ClientStatus.ACTIVE);

    // 4. Cria planejamento editorial
    const plan = await contentPlansService.create(ORG_ID, USER_ID, {
      clientId: client.id,
      title: 'Planejamento Março 2026',
      startDate: '2026-03-01T00:00:00.000Z',
      endDate: '2026-03-31T23:59:59.000Z',
    });

    // 5. Adiciona conteúdo v1
    const content = await contentsService.create(ORG_ID, USER_ID, {
      clientId: client.id,
      contentPlanId: plan.id,
      title: 'Post Lançamento Outono',
      type: ContentType.IMAGE,
      platform: SocialPlatform.INSTAGRAM,
      caption: 'Legenda v1',
    });
    expect(content.currentVersionNumber).toBe(1);

    // 6. Upload de mídia via URL assinada + confirmação
    const presigned = await mediaService.presignUpload(ORG_ID, USER_ID, {
      clientId: client.id,
      contentId: content.id,
      contentVersionId: content.currentVersion.id,
      fileName: 'arte-v1.png',
      mimeType: 'image/png',
      sizeBytes: 102400,
    });
    const confirmedMedia = await mediaService.confirmUpload(ORG_ID, USER_ID, presigned.asset.id);
    expect(confirmedMedia.status).toBe(MediaAssetStatus.READY);

    // 7. Envia para aprovação e gera link externo seguro
    const sentV1 = await approvalsService.sendForApproval(ORG_ID, USER_ID, content.id, {
      createShareLink: true,
    });
    expect(sentV1.shareToken).toBeTruthy();

    // 8. Cliente solicita alteração via portal externo
    const changeReq = await portalService.requestChanges(
      sentV1.shareToken!,
      content.id,
      {
        contentVersionId: content.currentVersion.id,
        approverName: 'Mariana Costa',
        feedback: 'Por favor, aumentar a fonte do título.',
      },
      { ipAddress: '127.0.0.1', userAgent: 'E2E' },
    );
    expect(changeReq.approvalStatus).toBe(ApprovalStatus.CHANGES_REQUESTED);

    // 9. Profissional cria v2 e reenvia para aprovação
    const v2 = await contentsService.createVersion(ORG_ID, USER_ID, content.id, {
      caption: 'Legenda v2 ajustada',
      changeSummary: 'Fonte do título aumentada conforme pedido.',
    });
    expect(v2.versionNumber).toBe(2);

    const sentV2 = await approvalsService.sendForApproval(ORG_ID, USER_ID, content.id, {
      createShareLink: true,
    });
    expect(sentV2.approvalRequest.status).toBe(ApprovalRequestStatus.PENDING);

    // 10. Cliente aprova v2
    const approvedV2 = await portalService.approveContent(
      sentV2.shareToken!,
      content.id,
      {
        contentVersionId: v2.id,
        approverName: 'Mariana Costa',
        feedback: 'Perfeito! Pode publicar.',
      },
      { ipAddress: '127.0.0.1', userAgent: 'E2E' },
    );
    expect(approvedV2.approvalStatus).toBe(ApprovalStatus.APPROVED);

    // 12. Histórico de versões v1 e v2 + decisões permanece íntegro
    const versions = await contentsService.listVersions(ORG_ID, content.id);
    expect(versions).toHaveLength(2);
    expect(versions[0]?.versionNumber).toBe(2);
    expect(versions[0]?.approvalDecisions).toHaveLength(1);
    expect(versions[1]?.versionNumber).toBe(1);
    expect(versions[1]?.approvalDecisions).toHaveLength(1);
    expect(state.notifications.length).toBeGreaterThanOrEqual(2);
    expect(state.logs.length).toBeGreaterThanOrEqual(8);
  });
});
