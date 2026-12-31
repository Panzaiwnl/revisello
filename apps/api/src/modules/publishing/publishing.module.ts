import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { SocialIntegrationsModule } from '../social-integrations/social-integrations.module';
import { PublishingCronController } from './controllers/publishing-cron.controller';
import { PublishingController } from './controllers/publishing.controller';
import { CronSecretGuard } from './guards/cron-secret.guard';
import { PublishingProcessorService } from './scheduler/publishing-processor.service';
import { PublishingService } from './services/publishing.service';

@Module({
  imports: [MediaModule, SocialIntegrationsModule],
  controllers: [PublishingController, PublishingCronController],
  providers: [CronSecretGuard, PublishingProcessorService, PublishingService],
  exports: [PublishingService, PublishingProcessorService],
})
export class PublishingModule {}
