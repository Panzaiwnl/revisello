import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/auth/public.decorator';
import { CronSecretGuard } from '../guards/cron-secret.guard';
import { PublishingProcessorService } from '../scheduler/publishing-processor.service';

@ApiTags('Internal Publishing Cron')
@Controller('internal/publishing')
export class PublishingCronController {
  constructor(private readonly processor: PublishingProcessorService) {}

  @Public()
  @UseGuards(CronSecretGuard)
  @Post('process-due')
  @ApiOperation({ summary: 'Processar publicações agendadas vencidas e retries pendentes (Cron)' })
  processDue() {
    return this.processor.processDuePublications(10);
  }
}
