import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: {
            isHealthy: jest.fn().mockResolvedValue(true),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns ok status and connected database when Prisma is healthy', async () => {
    const result = await controller.check();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('revisello-api');
    expect(result.database).toBe('connected');
    expect(typeof result.timestamp).toBe('string');
  });
});
