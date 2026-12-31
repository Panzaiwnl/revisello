import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

@Module({
  imports: [MediaModule],
  controllers: [PortalController],
  providers: [PortalService],
})
export class PortalModule {}
