import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ApprovalStatus, PublicationStatus } from '@revisello/shared';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorageService } from '../media/storage.service';
import { ContentsService } from './contents.service';

const ORG_A_ID = '11111111-1111-4111-8111-111111111111';
const CONTENT_ORG_B_ID = '99999999-9999-4999-8999-999999999999';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';

describe('ContentsService (State Machine, Versioning & Cross-Tenant Isolation)', () => {
  let service: ContentsService;
  let txMock: {
    content: { update: jest.Mock };
    contentVersion: { create: jest.Mock; update: jest.Mock };
    activityLog: { create: jest.Mock };
  };
  let prisma: {
    content: { findFirst: jest.Mock; update: jest.Mock };
    $transaction: jest.Mock;
    activityLog: { create: jest.Mock };
  };

  beforeEach(() => {
    txMock = {
      content: { update: jest.fn() },
      contentVersion: { create: jest.fn(), update: jest.fn() },
      activityLog: { create: jest.fn() },
    };

    prisma = {
      content: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      activityLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    };

    const storageService = {
      createSignedReadUrl: jest.fn().mockResolvedValue('https://signed.example/file'),
    };

    service = new ContentsService(
      prisma as unknown as PrismaService,
      storageService as unknown as StorageService,
    );
  });

  it('rejects invalid state transition (DRAFT -> APPROVED) with 422 UnprocessableEntityException', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-1',
      organizationId: ORG_A_ID,
      approvalStatus: ApprovalStatus.DRAFT,
      versions: [{ id: 'v1', caption: 'Texto', description: null, mediaAssets: [] }],
    });

    await expect(
      service.transitionStatus(ORG_A_ID, ACTOR_ID, 'content-1', {
        status: ApprovalStatus.APPROVED,
      }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('rejects moving empty content to AWAITING_APPROVAL', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-1',
      organizationId: ORG_A_ID,
      approvalStatus: ApprovalStatus.DRAFT,
      versions: [{ id: 'v1', caption: '', description: null, mediaAssets: [] }],
    });

    await expect(
      service.transitionStatus(ORG_A_ID, ACTOR_ID, 'content-1', {
        status: ApprovalStatus.AWAITING_APPROVAL,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('automatically forks a new ContentVersion and moves APPROVED content back to IN_PRODUCTION on edit', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-1',
      organizationId: ORG_A_ID,
      approvalStatus: ApprovalStatus.APPROVED,
      currentVersionId: 'v1',
      currentVersionNumber: 1,
      versions: [
        {
          id: 'v1',
          versionNumber: 1,
          description: 'Desc v1',
          caption: 'Legenda v1',
          hashtags: ['#v1'],
          isLocked: true,
        },
      ],
    });
    txMock.contentVersion.create.mockResolvedValue({ id: 'v2', versionNumber: 2 });
    txMock.content.update.mockResolvedValue({
      id: 'content-1',
      currentVersionId: 'v2',
      currentVersionNumber: 2,
      approvalStatus: ApprovalStatus.IN_PRODUCTION,
    });

    const updated = await service.update(ORG_A_ID, ACTOR_ID, 'content-1', {
      caption: 'Legenda alterada pós-aprovação',
    });

    expect(txMock.contentVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          contentId: 'content-1',
          versionNumber: 2,
          caption: 'Legenda alterada pós-aprovação',
        }),
      }),
    );
    expect(updated.approvalStatus).toBe(ApprovalStatus.IN_PRODUCTION);
    expect(updated.currentVersionNumber).toBe(2);
  });

  it('updates publicationStatus independently from approvalStatus', async () => {
    prisma.content.findFirst.mockResolvedValue({
      id: 'content-1',
      organizationId: ORG_A_ID,
      approvalStatus: ApprovalStatus.APPROVED,
      publicationStatus: PublicationStatus.UNSCHEDULED,
    });
    prisma.content.update.mockResolvedValue({
      id: 'content-1',
      approvalStatus: ApprovalStatus.APPROVED,
      publicationStatus: PublicationStatus.SCHEDULED,
    });

    const result = await service.updatePublicationStatus(ORG_A_ID, ACTOR_ID, 'content-1', {
      publicationStatus: PublicationStatus.SCHEDULED,
    });

    expect(result.publicationStatus).toBe(PublicationStatus.SCHEDULED);
    expect(result.approvalStatus).toBe(ApprovalStatus.APPROVED);
  });

  it('blocks Org A from accessing or transitioning content from Org B', async () => {
    prisma.content.findFirst.mockResolvedValue(null);

    await expect(service.findById(ORG_A_ID, CONTENT_ORG_B_ID)).rejects.toThrow(NotFoundException);
    await expect(
      service.transitionStatus(ORG_A_ID, ACTOR_ID, CONTENT_ORG_B_ID, {
        status: ApprovalStatus.IN_PRODUCTION,
      }),
    ).rejects.toThrow(NotFoundException);
  });
});
