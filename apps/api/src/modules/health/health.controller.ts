import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/public.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface HealthStatusResponse {
  status: 'ok';
  service: string;
  database: 'connected' | 'not_configured';
  timestamp: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Verifica disponibilidade da API e conectividade com o banco' })
  @ApiResponse({ status: 200, description: 'API operacional' })
  async check(): Promise<HealthStatusResponse> {
    const dbHealthy = await this.prisma.isHealthy();

    return {
      status: 'ok',
      service: 'revisello-api',
      database: dbHealthy ? 'connected' : 'not_configured',
      timestamp: new Date().toISOString(),
    };
  }
}
